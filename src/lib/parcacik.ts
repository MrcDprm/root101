import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İş parçacıkları. Bir süreç birden çok iş parçacığıyla çalışabilir. İş parçacıkları sürecin kodunu, verisini, öbeğini
// ve açık dosyalarını paylaşır; her birinin kendi yığını ve yazmaçları vardır. Çekirdek iş parçacıklarını ayrı ayrı
// planlar: çekirdek sayısı yetiyorsa aynı anda çalışırlar, yetmiyorsa çekirdekleri sırayla paylaşırlar.
//
// Benzetimde bir resim 4 şeride bölünür ve her şeridi işlemek 40 ms sürer. i. iş parçacığı i., i + t., ... şeritleri
// sırayla işler. Zaman 10 ms'lik dilimlerle ilerler; çekirdekten fazla iş parçacığı varsa her biri 20 ms çalışıp sırayı
// bırakır. Geçişlerin süresi hesaba katılmaz.

export const THREADS = [1, 2, 4] as const;
export type Threads = (typeof THREADS)[number];
export const CORES = [1, 2, 4] as const;
export type Cores = (typeof CORES)[number];
export const STRIPES = 4;
export const STRIPE_TICKS = 4;
export const TICK_MS = 10;
export const QUANTUM = 2;
export const ms = (ticks: number) => ticks * TICK_MS;
export const MAX_TICKS = STRIPES * STRIPE_TICKS;
export const PID = 500;

export interface Params {
  readonly threads: Threads;
  readonly cores: Cores;
}
export const ALL_PARAMS: readonly Params[] = THREADS.flatMap((threads) => CORES.map((cores) => ({ threads, cores })));
// i. iş parçacığının şeritleri.
export const stripesOf = (t: number, i: number) => Array.from({ length: STRIPES / t }, (_, k) => i + k * t);

export interface Run {
  // lanes[k][c]: k. dilimde c. çekirdekte çalışan iş parçacığı; boşsa null.
  readonly lanes: readonly (readonly (number | null)[])[];
  readonly total: number;
  readonly idle: number;
}
export function simulate(p: Params): Run {
  const t = p.threads;
  const rem = Array.from({ length: t }, () => MAX_TICKS / t);
  const slice = Array.from({ length: t }, () => 0);
  const queue = Array.from({ length: t }, (_, i) => i);
  const cores: (number | null)[] = Array.from({ length: p.cores }, () => null);
  const lanes: (number | null)[][] = [];
  let idle = 0;
  const dispatch = () => {
    for (let c = 0; c < cores.length; c++)
      if (cores[c] === null && queue.length > 0) {
        cores[c] = queue.shift()!;
        slice[cores[c]!] = 0;
      }
  };
  dispatch();
  while (rem.some((x) => x > 0)) {
    lanes.push([...cores]);
    for (const x of cores) {
      if (x === null) idle++;
      else {
        rem[x]!--;
        slice[x]!++;
      }
    }
    for (let c = 0; c < cores.length; c++) if (cores[c] !== null && rem[cores[c]!] === 0) cores[c] = null;
    // Dilimi dolan iş parçacığı yalnız boş çekirdeğe sığmayan biri bekliyorsa sırayı bırakır.
    let preempt = queue.length - cores.filter((x) => x === null).length;
    for (let c = 0; c < cores.length; c++) {
      const x = cores[c];
      if (x === null || slice[x]! < QUANTUM) continue;
      if (preempt > 0) {
        preempt--;
        cores[c] = null;
        queue.push(x);
      } else slice[x] = 0;
    }
    dispatch();
  }
  return { lanes, total: lanes.length, idle };
}
export const speedup = (p: Params) => MAX_TICKS / simulate(p).total;

// k dilim sonunda her şeridin işlenmiş dilim sayısı.
export function progress(p: Params, run: Run, upto: number): number[] {
  const done = Array.from({ length: p.threads }, () => 0);
  for (let k = 0; k < Math.min(upto, run.total); k++) for (const x of run.lanes[k]!) if (x !== null) done[x]!++;
  const out = Array.from({ length: STRIPES }, () => 0);
  for (let i = 0; i < p.threads; i++) {
    let d = done[i]!;
    for (const s of stripesOf(p.threads, i)) {
      out[s] = Math.min(STRIPE_TICKS, d);
      d = Math.max(0, d - STRIPE_TICKS);
    }
  }
  return out;
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: { threads: 1, cores: 4 } },
  { id: 'tek', show: 'calisma', p: { threads: 1, cores: 4 } },
  { id: 'yapi', show: 'hazir', p: { threads: 4, cores: 4 } },
  { id: 'paralel', show: 'calisma', p: { threads: 4, cores: 4 } },
  { id: 'tek-cekirdek', show: 'calisma', p: { threads: 4, cores: 1 } },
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

// Sahne o anda neyi gösterir: geçen zaman, şeritlerin ilerleyişi ve o an hangi iş parçacığının hangi çekirdekte olduğu.
export function visible(stage: Stage, q: number) {
  const run = simulate(stage.p);
  const t = stage.show === 'calisma' ? run.total * q : 0;
  const k = Math.min(Math.floor(t + 1e-9), run.total);
  // Şerit ilerleyişi o anki dilimin içinde de yürür.
  const before = progress(stage.p, run, k);
  const after = progress(stage.p, run, k + 1);
  const stripes = before.map((b, i) => (k >= run.total ? b : b + (after[i]! - b) * (t - k)) / STRIPE_TICKS);
  const now = k < run.total && stage.show === 'calisma' ? run.lanes[k]! : Array.from({ length: stage.p.cores }, () => null);
  return { run, t, stripes, now, done: stage.show === 'calisma' && k >= run.total };
}

export type Box = readonly [number, number, number, number];
export interface ParcacikLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Solda süreç ve iş parçacıkları, sağda resim, altta çekirdekler.
  readonly process: Box;
  readonly image: Box;
  readonly cores: Box;
  readonly label: number;
  readonly gap: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const PARCACIK_WIDE: ParcacikLayout = {
  width: 600,
  height: 400,
  font: 13,
  process: [14, 330, 14, 206],
  image: [342, 586, 14, 206],
  cores: [14, 586, 218, 374],
  label: 24,
  gap: 6,
  lineH: 24,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const PARCACIK_NARROW: ParcacikLayout = {
  width: 400,
  height: 290,
  font: 11,
  process: [8, 210, 8, 150],
  image: [218, 392, 8, 150],
  cores: [8, 392, 158, 270],
  label: 18,
  gap: 4,
  lineH: 17,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: ParcacikLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Ortak bölümün kutusu: başlığın altında iki satır.
export const sharedBox = (v: ParcacikLayout): Box => {
  const P = v.process;
  return [P[0] + v.pad, P[1] - v.pad, rowY(v, P, 0) + 6, rowY(v, P, 2) + 6];
};
// i. iş parçacığının kutusu.
export const threadBox = (v: ParcacikLayout, i: number): Box => {
  const P = v.process;
  const x0 = P[0] + v.pad;
  const w = (P[1] - P[0] - 2 * v.pad - v.gap * 3) / 4;
  return [x0 + i * (w + v.gap), x0 + i * (w + v.gap) + w, sharedBox(v)[3] + v.gap + 2, P[3] - v.pad];
};
// Resimde i. şeridin çubuğu.
export const stripeBar = (v: ParcacikLayout, i: number): Box => {
  const I = v.image;
  const y = rowY(v, I, i + 1);
  return [I[0] + v.pad + v.label, I[1] - v.pad, y - v.font + 1, y + 4];
};
// Çekirdek şeridinde k. dilimin hücresi.
export const cellX = (v: ParcacikLayout, k: number): readonly [number, number] => {
  const x0 = v.cores[0] + v.pad + v.label;
  const w = (v.cores[1] - v.pad - x0) / MAX_TICKS;
  return [x0 + k * w, x0 + (k + 1) * w];
};

// Deneyin adım metni; anahtarlar src/i18n/parcacik-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { threads: t, cores: c } = stage.p;
  const vars = { t, c, s: ms(simulate(stage.p).total), h: speedup(stage.p), b: c - t };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', vars), part(t === 1 ? 'hazir-tek' : 'hazir-paylasim')] };
  const fit = t < c ? (c - t === 1 ? 'bos-1' : 'bos') : t > c ? (c === 1 ? 'sira-1' : 'sira') : t === 1 ? 'tam-1' : 'tam';
  return { title: part('b-calisma'), body: [part('sure', vars), part(fit, vars)] };
}

export interface ParcacikLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ParcacikLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
