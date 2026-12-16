import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Kilit ve mutex. İki iş parçacığı aynı kilitle korunan kritik bölgeye girmek ister. Üç kilit karşılaştırılır:
// - bayrak: önce bayrağı okur, 0 ise 1 yazar. Okuma ile yazma iki ayrı komut olduğu için ikisi aynı anda 0 okuyup birlikte
//   girebilir; kilit kendisi bir yarış durumudur.
// - tas: test-and-set, x86'da xchg. Eski değeri okuyup yerine 1 yazmak tek bölünmez komuttur. Kilit doluysa iş parçacığı
//   komutu tekrar tekrar dener, yani döner; buna dönen kilit, spinlock denir.
// - mutex: aynı bölünmez komutla dener, kilit doluysa döneceğine uyur ve işlemciyi bırakır. Kilidi bırakan, uyuyanı
//   uyandırır. Linux'ta pthread mutex futex üzerine kuruludur: kilit boşsa çekirdeğe hiç girilmez, doluysa futex sistem
//   çağrısıyla uyunur.
//
// Tek çekirdekte dönen kilit kötüdür: kilidi tutan çalışmazken bekleyen bütün zaman dilimini boşa harcar. Çok çekirdekte
// kısa bir kritik bölge için dönmek, uyuyup uyanmaktan hızlıdır.

export const IMPLS = ['bayrak', 'tas', 'mutex'] as const;
export type Impl = (typeof IMPLS)[number];
export const CORES = [1, 2] as const;
export type Cores = (typeof CORES)[number];
// Kritik bölgedeki iş adımı sayısı ve tek çekirdekte zaman dilimi.
export const CS = 2;
export const QUANTUM = 3;
export const THREADS = [0, 1] as const;

export interface Params {
  readonly impl: Impl;
  readonly cores: Cores;
}
export const ALL_PARAMS: readonly Params[] = IMPLS.flatMap((impl) => CORES.map((cores) => ({ impl, cores })));

// Bir iş parçacığının bir adımda yaptığı. don: kilidi denedi, dolu buldu, yeniden deneyecek. uyu: dolu buldu ve uyudu.
export type Act = 'oku' | 'yaz' | 'tas' | 'don' | 'uyu' | 'uyan' | 'is' | 'ac';
export type ThreadState = 'hazir' | 'calisiyor' | 'donuyor' | 'uyuyor' | 'bitti';
type Phase = 'al' | 'yaz' | 'kritik' | 'birak' | 'uyuyor' | 'uyanacak' | 'bitti';

export interface Snapshot {
  readonly lock: 0 | 1;
  // Kritik bölgedeki iş parçacıkları.
  readonly inside: readonly number[];
  readonly state: readonly [ThreadState, ThreadState];
  // Uyuyan iş parçacıkları.
  readonly sleeping: readonly number[];
}
export interface Tick {
  readonly acts: readonly [Act | null, Act | null];
  readonly after: Snapshot;
}
export interface Run {
  readonly ticks: readonly Tick[];
  readonly initial: Snapshot;
  // Kritik bölgede aynı anda bulunan en fazla iş parçacığı.
  readonly maxInside: number;
  // Dönerek harcanan adım sayısı.
  readonly spins: number;
  // İkinci iş parçacığının bittiği adım.
  readonly finish: number;
}

// Benzetim. İki çekirdekte iki iş parçacığı aynı adımda çalışır; okumalar adımın başındaki kilidi görür, aynı adımdaki
// iki bölünmez deneme ise sıraya girer ve birinci kazanır. Tek çekirdekte birinci başlar; zaman dilimi QUANTUM adımdır,
// uyuyan ya da biten iş parçacığı işlemciyi hemen bırakır.
export function simulate(p: Params): Run {
  let lock: 0 | 1 = 0;
  const phase: Phase[] = ['al', 'al'];
  const work = [0, 0];
  let spins = 0;
  let maxInside = 0;
  const ticks: Tick[] = [];
  const inside = () => THREADS.filter((t) => phase[t] === 'kritik' || phase[t] === 'birak');
  const runnable = (t: number) => phase[t] !== 'bitti' && phase[t] !== 'uyuyor';
  const snapshot = (acts: readonly (Act | null)[]): Snapshot => ({
    lock,
    inside: inside(),
    state: THREADS.map((t): ThreadState =>
      phase[t] === 'bitti' ? 'bitti' : phase[t] === 'uyuyor' ? 'uyuyor' : acts[t] === 'don' ? 'donuyor' : acts[t] ? 'calisiyor' : 'hazir',
    ) as [ThreadState, ThreadState],
    sleeping: THREADS.filter((t) => phase[t] === 'uyuyor'),
  });
  const initial = snapshot([null, null]);
  const step = (t: number, held: 0 | 1): Act => {
    const ph = phase[t]!;
    if (ph === 'al') {
      if (p.impl === 'bayrak') {
        // Yalnız okur; 0 gördüyse bir sonraki adımda 1 yazar, bu arada bakmaz.
        if (held === 1) {
          spins++;
          return 'don';
        }
        phase[t] = 'yaz';
        return 'oku';
      }
      if (held === 0 && lock === 0) {
        lock = 1;
        phase[t] = 'kritik';
        return 'tas';
      }
      if (p.impl === 'mutex') {
        phase[t] = 'uyuyor';
        return 'uyu';
      }
      spins++;
      return 'don';
    }
    if (ph === 'yaz') {
      lock = 1;
      phase[t] = 'kritik';
      return 'yaz';
    }
    if (ph === 'kritik') {
      work[t]!++;
      if (work[t] === CS) phase[t] = 'birak';
      return 'is';
    }
    if (ph === 'birak') {
      lock = 0;
      phase[t] = 'bitti';
      // Uyuyan iş parçacığı uyanır ve kilidi yeniden dener.
      for (const o of THREADS) if (phase[o] === 'uyuyor') phase[o] = 'uyanacak';
      return 'ac';
    }
    // uyanacak: çekirdek onu yeniden çalıştırır, sonra kilidi dener.
    phase[t] = 'al';
    return 'uyan';
  };
  let cur = 0;
  let slice = 0;
  while (phase.some((x) => x !== 'bitti')) {
    const held = lock;
    const acts: [Act | null, Act | null] = [null, null];
    if (p.cores === 2) {
      // Bu adımda uyanan iş parçacığı ancak bir sonraki adımda çalışır.
      const ready = THREADS.filter(runnable);
      for (const t of ready) acts[t] = step(t, held);
    } else {
      if (!runnable(cur)) {
        cur = 1 - cur;
        slice = 0;
      }
      acts[cur] = step(cur, held);
      slice++;
      const other = 1 - cur;
      if (!runnable(cur) || (slice >= QUANTUM && runnable(other))) {
        cur = other;
        slice = 0;
      } else if (slice >= QUANTUM) slice = 0;
    }
    maxInside = Math.max(maxInside, inside().length);
    ticks.push({ acts, after: snapshot(acts) });
  }
  const finish = ticks.length;
  return { ticks, initial, maxInside, spins, finish };
}
export const broken = (p: Params) => simulate(p).maxInside > 1;

// Kod satırları ve her adımda hangi satırların çalıştığı. Satır sayısı her kilitte aynı yerde başlar.
export const CODE: Record<Impl, readonly string[]> = {
  bayrak: ['oku', 'kontrol', 'yaz', 'kritik', 'birak'],
  tas: ['tas', 'kontrol', 'kritik', 'birak'],
  mutex: ['tas', 'uyu', 'kritik', 'birak', 'uyandir'],
};
export function linesOf(impl: Impl, a: Act): readonly number[] {
  const code = CODE[impl];
  const at = (x: string) => code.indexOf(x);
  switch (a) {
    case 'oku':
      return [at('oku'), at('kontrol')];
    case 'yaz':
      return [at('yaz')];
    case 'tas':
      return [at('tas')];
    case 'don':
      return impl === 'bayrak' ? [at('oku'), at('kontrol')] : [at('tas'), at('kontrol')];
    case 'uyu':
      return [at('tas'), at('uyu')];
    case 'uyan':
      return [at('uyu')];
    case 'is':
      return [at('kritik')];
    case 'ac':
      return impl === 'mutex' ? [at('birak'), at('uyandir')] : [at('birak')];
  }
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (impl: Impl, cores: Cores): Params => ({ impl, cores });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P('bayrak', 2) },
  { id: 'bayrak', show: 'calisma', p: P('bayrak', 2) },
  { id: 'tas-iki', show: 'calisma', p: P('tas', 2) },
  { id: 'tas-tek', show: 'calisma', p: P('tas', 1) },
  { id: 'mutex', show: 'calisma', p: P('mutex', 1) },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'calisma', show: 'calisma', p },
];

export const STEP_MS = 6000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly fade: number;
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  if (step === 0) return { step, stage, fade: 1, q: 1 };
  return { step, stage, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.95 - FADE)) };
}

export interface View {
  readonly run: Run;
  readonly k: number;
  readonly now: Snapshot;
  readonly last: number | null;
  readonly done: boolean;
}
// Sahne o anda neyi gösterir: adımlar zamanla eşit aralıklarla tamamlanır.
export function visible(stage: Stage, q: number): View {
  const run = simulate(stage.p);
  const n = run.ticks.length;
  const k = stage.show === 'calisma' ? Math.min(n, Math.floor(q * n + 1e-9)) : 0;
  return { run, k, now: k === 0 ? run.initial : run.ticks[k - 1]!.after, last: k > 0 ? k - 1 : null, done: k === n && stage.show === 'calisma' };
}

export type Box = readonly [number, number, number, number];
export interface MutexLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Solda ve sağda iş parçacıkları, ortada kilit, altta adım çizelgesi ve sonuç.
  readonly threads: readonly [Box, Box];
  readonly lock: Box;
  readonly chart: Box;
  readonly result: Box;
  readonly label: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const MUTEX_WIDE: MutexLayout = {
  width: 600,
  height: 400,
  font: 13,
  threads: [
    [14, 224, 14, 192],
    [376, 586, 14, 192],
  ],
  lock: [236, 364, 40, 166],
  chart: [14, 586, 204, 310],
  result: [14, 586, 322, 372],
  label: 34,
  lineH: 22,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const MUTEX_NARROW: MutexLayout = {
  width: 400,
  height: 290,
  font: 11,
  threads: [
    [4, 142, 8, 140],
    [258, 396, 8, 140],
  ],
  lock: [150, 250, 26, 122],
  chart: [4, 396, 148, 216],
  result: [4, 396, 224, 256],
  label: 20,
  lineH: 15.5,
  pad: 8,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: MutexLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
export const MAX_TICKS = Math.max(...ALL_PARAMS.map((p) => simulate(p).ticks.length));
export const cellW = (v: MutexLayout) => (v.chart[1] - v.chart[0] - 2 * v.pad - v.label) / MAX_TICKS;

// Deneyin adım metni; anahtarlar src/i18n/mutex-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const vars = { n: r.finish, s: r.spins, q: QUANTUM, c: CS };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.impl}`, vars), part(`hazir-${p.cores}`, vars)] };
  const body = [part(`calisma-${p.impl}-${p.cores}`, vars), part(r.maxInside > 1 ? 'sonuc-bozuk' : 'sonuc-tamam', vars)];
  return { title: part('b-calisma'), body };
}

export interface MutexLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): MutexLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
