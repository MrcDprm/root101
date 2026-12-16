import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Semafor. Semafor bir sayaçtır ve yalnız iki bölünmez işlemle değişir. wait, sayaç sıfırdan büyükse onu bir azaltır; sıfırsa
// iş parçacığını semaforun bekleme kuyruğuna koyar ve uyutur. signal, kuyrukta bekleyen varsa birini uyandırır; yoksa
// sayacı bir artırır. POSIX'te bu iki işlem sem_wait ve sem_post adını taşır. Başlangıç değeri 1 olan semafor bir kilit gibi
// çalışır; buna ikili semafor denir. Değeri k olan sayan semafor, k tane aynı kaynağı paylaştırır.
//
// Sahnede dört iş parçacığı bir veritabanı bağlantı havuzundan bağlantı ister. Semaforun değeri havuzdaki boş bağlantı
// sayısıdır. Deneyde iki tipik hata seçilebilir: birinci iş parçacığı signal çağırmayı unutur ya da iki kez çağırır.

export const SIZES = [1, 2, 3] as const;
export type Size = (typeof SIZES)[number];
export const MISTAKES = ['yok', 'unutur', 'fazla'] as const;
export type Mistake = (typeof MISTAKES)[number];
// Her iş parçacığının bağlantıyı kullanma süresi, adım.
export const USE = [3, 2, 2, 1] as const;
export const THREADS = [0, 1, 2, 3] as const;

export interface Params {
  readonly size: Size;
  readonly mistake: Mistake;
}
export const ALL_PARAMS: readonly Params[] = SIZES.flatMap((size) => MISTAKES.map((mistake) => ({ size, mistake })));

// al: wait sayacı azalttı. bekle: wait sayacı sıfır buldu, kuyruğa girdi. sira: kuyrukta uyuyor. is: bağlantıyı kullanıyor.
// ver: signal çağırdı. ver2: iki kez çağırdı. cik: çağırmadan çıktı.
export type Act = 'al' | 'bekle' | 'sira' | 'is' | 'ver' | 'ver2' | 'cik';
type Phase = 'gel' | 'kuyruk' | 'kullan' | 'ver' | 'bitti';
export type Outcome = 'tamam' | 'takildi' | 'sizinti' | 'asim' | 'sisme';

export interface Snapshot {
  readonly value: number;
  readonly queue: readonly number[];
  // Havuzdaki bağlantıları kim kullanıyor; havuzdan fazla kullanıcı varsa fazlası sona eklenir.
  readonly slots: readonly (number | null)[];
}
export interface Tick {
  readonly acts: readonly (Act | null)[];
  readonly after: Snapshot;
}
export interface Run {
  readonly ticks: readonly Tick[];
  readonly initial: Snapshot;
  // Aynı anda bağlantı tutan en fazla iş parçacığı.
  readonly maxUsers: number;
  // Sonsuza kadar bekleyen iş parçacıkları.
  readonly stuck: readonly number[];
  readonly final: number;
  readonly outcome: Outcome;
}

// Benzetim. Dördü de ilk adımda sırayla wait çağırır. Her iş parçacığı kendi çekirdeğinde çalışır; bir adımda herkes bir iş
// yapar. Uyandırılan iş parçacığı bağlantıyı doğrudan alır ve bir sonraki adımda kullanmaya başlar. Kimse ilerleyemiyorsa
// benzetim durur: kuyruktakiler sonsuza kadar bekler.
export function simulate(p: Params): Run {
  let value: number = p.size;
  const queue: number[] = [];
  const phase: Phase[] = THREADS.map(() => 'gel');
  const left: number[] = [...USE];
  const slots: (number | null)[] = Array.from({ length: p.size }, () => null);
  const ticks: Tick[] = [];
  let maxUsers = 0;
  const take = (t: number) => {
    phase[t] = 'kullan';
    left[t] = USE[t]!;
    const free = slots.indexOf(null);
    if (free >= 0) slots[free] = t;
    else slots.push(t);
  };
  const release = (t: number) => {
    const at = slots.indexOf(t);
    if (at >= p.size) slots.splice(at, 1);
    else if (at >= 0) slots[at] = null;
  };
  const signal = () => {
    const w = queue.shift();
    if (w === undefined) value++;
    else take(w);
  };
  const snapshot = (): Snapshot => ({ value, queue: [...queue], slots: [...slots] });
  const initial = snapshot();
  while (phase.some((x) => x !== 'bitti')) {
    const start = [...phase];
    // Kuyruk dışında iş yapabilecek kimse yoksa ilerleme yoktur.
    if (start.every((x) => x === 'kuyruk' || x === 'bitti')) break;
    const acts: (Act | null)[] = THREADS.map(() => null);
    for (const t of THREADS) {
      const ph = start[t];
      if (ph === 'gel') {
        if (value > 0) {
          value--;
          take(t);
          acts[t] = 'al';
        } else {
          phase[t] = 'kuyruk';
          queue.push(t);
          acts[t] = 'bekle';
        }
      } else if (ph === 'kuyruk') acts[t] = 'sira';
      else if (ph === 'kullan') {
        left[t]!--;
        if (left[t] === 0) phase[t] = 'ver';
        acts[t] = 'is';
      } else if (ph === 'ver') {
        release(t);
        phase[t] = 'bitti';
        const calls = t === 0 ? (p.mistake === 'unutur' ? 0 : p.mistake === 'fazla' ? 2 : 1) : 1;
        acts[t] = calls === 0 ? 'cik' : calls === 2 ? 'ver2' : 'ver';
        for (let i = 0; i < calls; i++) signal();
      }
    }
    maxUsers = Math.max(maxUsers, slots.filter((x) => x !== null).length);
    ticks.push({ acts, after: snapshot() });
  }
  const stuck = THREADS.filter((t) => phase[t] === 'kuyruk');
  const outcome: Outcome = stuck.length > 0 ? 'takildi' : maxUsers > p.size ? 'asim' : value < p.size ? 'sizinti' : value > p.size ? 'sisme' : 'tamam';
  return { ticks, initial, maxUsers, stuck, final: value, outcome };
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (size: Size, mistake: Mistake): Params => ({ size, mistake });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P(2, 'yok') },
  { id: 'sayan', show: 'calisma', p: P(2, 'yok') },
  { id: 'ikili', show: 'calisma', p: P(1, 'yok') },
  { id: 'unutur', show: 'calisma', p: P(1, 'unutur') },
  { id: 'fazla', show: 'calisma', p: P(1, 'fazla') },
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
export interface SemaforLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Solda semafor, sağda bağlantı havuzu, altta adım çizelgesi ve sonuç.
  readonly sem: Box;
  readonly pool: Box;
  readonly chart: Box;
  readonly result: Box;
  readonly label: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const SEMAFOR_WIDE: SemaforLayout = {
  width: 600,
  height: 400,
  font: 13,
  sem: [14, 230, 14, 130],
  pool: [242, 586, 14, 130],
  chart: [14, 586, 142, 322],
  result: [14, 586, 334, 372],
  label: 34,
  lineH: 22,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const SEMAFOR_NARROW: SemaforLayout = {
  width: 400,
  height: 290,
  font: 11,
  sem: [4, 148, 8, 96],
  pool: [154, 396, 8, 96],
  chart: [4, 396, 104, 216],
  result: [4, 396, 224, 256],
  label: 20,
  lineH: 15.5,
  pad: 8,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: SemaforLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
export const MAX_TICKS = Math.max(...ALL_PARAMS.map((p) => simulate(p).ticks.length));
export const cellW = (v: SemaforLayout) => (v.chart[1] - v.chart[0] - 2 * v.pad - v.label) / MAX_TICKS;
// Havuzda çizilecek en fazla yuva: en büyük havuz ve bir taşan kullanıcı.
export const MAX_SLOTS = Math.max(...ALL_PARAMS.map((p) => Math.max(p.size, simulate(p).maxUsers)));

// Deneyin adım metni; anahtarlar src/i18n/semafor-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const vars = { k: p.size, n: r.ticks.length, m: r.maxUsers, w: r.stuck.length, s: r.final };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${p.size === 1 ? 'ikili' : 'sayan'}`, vars), part(`hazir-${p.mistake}`, vars)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${r.outcome}`, vars)] };
}

export interface SemaforLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): SemaforLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
