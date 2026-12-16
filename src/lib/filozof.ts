import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Yemek yiyen filozoflar. Beş filozof yuvarlak bir masada oturur, aralarında beş çatal vardır. Yemek için iki yanındaki iki
// çatalı da almak gerekir. Dijkstra'nın bu problemi, kaynak paylaşan iş parçacıklarında kilitlenmeyi ve açlığı gösterir.
//
// Saf çözümde herkes önce solundaki, sonra sağındaki çatalı alır. Beşi aynı anda acıkırsa herkes sol çatalı alır ve sağ
// çatalı sonsuza kadar bekler: döngüsel bekleme, yani kilitlenme. Üç bilinen çözüm:
//   sıra: çatallar numaralıdır, herkes önce küçük numaralıyı alır; döngü kırılır.
//   garson: masaya aynı anda en çok dört kişi oturur; değeri 4 olan bir semafor.
//   ikisi: bir monitör içinde iki çatal da boşsa ikisini birden alır, değilse bekler.
//
// Benzetimde her filozof bir kez yer. Her adımda herkes bir iş yapar. Bir adımda bir çatal alınır; aynı çatalı aynı adımda
// iki kişi isterse küçük numaralı filozof alır. Bırakılan çatal bir sonraki adımda alınabilir.

export const STRATEGIES = ['saf', 'sira', 'garson', 'ikisi'] as const;
export type Strategy = (typeof STRATEGIES)[number];
export const STARTS = ['ayni', 'kademeli'] as const;
export type Start = (typeof STARTS)[number];
export const N = 5;
export const PHILOSOPHERS = [0, 1, 2, 3, 4] as const;
// Yemek süresi, adım.
export const EAT = 2;
// Acıkmadan önce düşünme süreleri: aynı anda ya da kademeli.
export const THINK: Readonly<Record<Start, readonly number[]>> = {
  ayni: [0, 0, 0, 0, 0],
  kademeli: [0, 2, 1, 3, 1],
};
// Garson çözümünde masadaki yer sayısı.
export const SEATS = N - 1;

export interface Params {
  readonly strategy: Strategy;
  readonly start: Start;
}
export const ALL_PARAMS: readonly Params[] = STRATEGIES.flatMap((strategy) => STARTS.map((start) => ({ strategy, start })));

// Filozofun çatal sırası: saf ve garsonda önce sol, sonra sağ; sırada önce küçük numaralı.
export const left = (i: number) => i;
export const right = (i: number) => (i + 1) % N;
export const forkOrder = (s: Strategy, i: number): readonly [number, number] =>
  s === 'sira' ? [Math.min(left(i), right(i)), Math.max(left(i), right(i))] : [left(i), right(i)];

// dusun: düşünüyor. otur: garsonu bekliyor. al: bir çatal aldı. al2: iki çatalı birden aldı. bekle: çatal bekliyor.
// ye: yiyor. Yemeğin son adımında çatallar bırakılır.
export type Act = 'dusun' | 'otur' | 'al' | 'al2' | 'bekle' | 'ye';
export type State = 'dusunuyor' | 'ac' | 'yiyor' | 'bitti';
export type Outcome = 'tamam' | 'kilitlenme';

export interface Snapshot {
  // Her çatalı tutan filozof.
  readonly forks: readonly (number | null)[];
  readonly states: readonly State[];
  // Garsonda masada oturanların sayısı.
  readonly seated: number;
}
export interface Tick {
  readonly acts: readonly (Act | null)[];
  readonly after: Snapshot;
}
export interface Run {
  readonly ticks: readonly Tick[];
  readonly initial: Snapshot;
  readonly outcome: Outcome;
  // Aynı anda yiyen en fazla filozof ve en uzun bekleme.
  readonly maxEating: number;
  readonly waits: readonly number[];
  readonly fed: number;
}

type Phase = 'dusun' | 'otur' | 'catal' | 'ye' | 'bitti';

export function simulate(p: Params): Run {
  const forks: (number | null)[] = Array.from({ length: N }, () => null);
  const phase: Phase[] = PHILOSOPHERS.map(() => 'dusun');
  const thinkLeft = [...THINK[p.start]];
  const eatLeft: number[] = PHILOSOPHERS.map(() => EAT);
  const seatedSet = new Set<number>();
  const waits: number[] = PHILOSOPHERS.map(() => 0);
  const ticks: Tick[] = [];
  let maxEating = 0;
  const state = (i: number): State => (phase[i] === 'dusun' ? 'dusunuyor' : phase[i] === 'ye' ? 'yiyor' : phase[i] === 'bitti' ? 'bitti' : 'ac');
  const snapshot = (): Snapshot => ({ forks: [...forks], states: PHILOSOPHERS.map(state), seated: seatedSet.size });
  // Düşünme süresi 0 olan baştan açtır.
  for (const i of PHILOSOPHERS) if (thinkLeft[i] === 0) phase[i] = p.strategy === 'garson' ? 'otur' : 'catal';
  const initial = snapshot();
  for (let guard = 0; guard < 60 && phase.some((x) => x !== 'bitti'); guard++) {
    const startForks = [...forks];
    const startSeated = seatedSet.size;
    const claimed = new Set<number>();
    const released: number[] = [];
    const leaving: number[] = [];
    const acts: (Act | null)[] = PHILOSOPHERS.map(() => null);
    let seatsTaken = 0;
    let progress = false;
    const free = (f: number) => startForks[f] === null && !claimed.has(f);
    for (const i of PHILOSOPHERS) {
      const ph = phase[i];
      if (ph === 'bitti') continue;
      if (ph === 'dusun') {
        acts[i] = 'dusun';
        thinkLeft[i]!--;
        if (thinkLeft[i] === 0) phase[i] = p.strategy === 'garson' ? 'otur' : 'catal';
        progress = true;
        continue;
      }
      if (ph === 'otur') {
        if (startSeated + seatsTaken < SEATS) {
          seatsTaken++;
          seatedSet.add(i);
          phase[i] = 'catal';
          // Oturduğu adımda ilk çatalını da dener.
        } else {
          acts[i] = 'otur';
          waits[i]!++;
          continue;
        }
      }
      if (phase[i] === 'catal') {
        const [a, b] = forkOrder(p.strategy, i);
        if (p.strategy === 'ikisi') {
          if (free(a) && free(b)) {
            claimed.add(a).add(b);
            forks[a] = i;
            forks[b] = i;
            acts[i] = 'al2';
            phase[i] = 'ye';
            progress = true;
          } else {
            acts[i] = 'bekle';
            waits[i]!++;
          }
          continue;
        }
        const next = forks[a] === i ? b : a;
        if (free(next)) {
          claimed.add(next);
          forks[next] = i;
          acts[i] = 'al';
          if (forks[a] === i && forks[b] === i) phase[i] = 'ye';
          progress = true;
        } else {
          acts[i] = acts[i] ?? 'bekle';
          waits[i]!++;
        }
        continue;
      }
      if (ph === 'ye') {
        acts[i] = 'ye';
        eatLeft[i]!--;
        progress = true;
        if (eatLeft[i] === 0) {
          for (const f of [left(i), right(i)]) released.push(f);
          leaving.push(i);
        }
      }
    }
    // Yemeği biten çatalları ve yerini adımın sonunda bırakır.
    for (const f of released) forks[f] = null;
    for (const i of leaving) {
      phase[i] = 'bitti';
      seatedSet.delete(i);
    }
    maxEating = Math.max(maxEating, acts.filter((a) => a === 'ye').length);
    ticks.push({ acts, after: snapshot() });
    if (!progress) break;
  }
  const fed = phase.filter((x) => x === 'bitti').length;
  return { ticks, initial, outcome: fed < N ? 'kilitlenme' : 'tamam', maxEating, waits, fed };
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (strategy: Strategy, start: Start): Params => ({ strategy, start });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P('saf', 'ayni') },
  { id: 'saf', show: 'calisma', p: P('saf', 'ayni') },
  { id: 'kademeli', show: 'calisma', p: P('saf', 'kademeli') },
  { id: 'sira', show: 'calisma', p: P('sira', 'ayni') },
  { id: 'garson', show: 'calisma', p: P('garson', 'ayni') },
  { id: 'ikisi', show: 'calisma', p: P('ikisi', 'ayni') },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'calisma', show: 'calisma', p },
];

export const STEP_MS = 7000;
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
  readonly last: number;
  readonly done: boolean;
}
export function visible(stage: Stage, q: number): View {
  const run = simulate(stage.p);
  const n = run.ticks.length;
  const k = stage.show === 'calisma' ? Math.min(n, Math.floor(q * n + 1e-9)) : 0;
  return { run, k, now: k === 0 ? run.initial : run.ticks[k - 1]!.after, last: k - 1, done: k === n && stage.show === 'calisma' };
}

// En uzun bekleyen filozof ve beklemesi; eşitlikte küçük numaralı.
export const longestWait = (r: Run) => {
  const w = Math.max(...r.waits);
  return { w, who: r.waits.indexOf(w) };
};

export type Box = readonly [number, number, number, number];
export interface FilozofLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Solda masa, sağda kural ve açıklama, altta adım çizelgesi ve sonuç satırı.
  readonly table: Box;
  readonly rule: Box;
  readonly chart: Box;
  readonly result: Box;
  // Masa: filozofların çemberi, filozof dairesi, masa ve çatal yarıçapı, çatal uzunluğu.
  readonly ring: number;
  readonly seat: number;
  readonly board: number;
  readonly fork: number;
  readonly forkLen: number;
  readonly label: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const FILOZOF_WIDE: FilozofLayout = {
  width: 600,
  height: 400,
  font: 13,
  table: [14, 296, 14, 246],
  rule: [308, 586, 14, 246],
  chart: [14, 586, 256, 336],
  result: [14, 586, 344, 372],
  ring: 88,
  seat: 17,
  board: 60,
  fork: 46,
  forkLen: 22,
  label: 30,
  lineH: 22,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const FILOZOF_NARROW: FilozofLayout = {
  width: 400,
  height: 290,
  font: 11,
  table: [4, 196, 8, 178],
  rule: [202, 396, 8, 178],
  chart: [4, 396, 184, 246],
  result: [4, 396, 252, 274],
  ring: 63,
  seat: 13,
  board: 42,
  fork: 32,
  forkLen: 16,
  label: 22,
  lineH: 15.5,
  pad: 8,
  footY: 287,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: FilozofLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
export const MAX_TICKS = Math.max(...ALL_PARAMS.map((p) => simulate(p).ticks.length));
// Çizelgede kenar boşluğu dar tutulur: beş satır sığsın.
export const CHART_PAD = 6;
export const cellW = (v: FilozofLayout) => (v.chart[1] - v.chart[0] - 2 * CHART_PAD - v.label) / MAX_TICKS;
export const chartRowH = (v: FilozofLayout) => (v.chart[3] - v.chart[2] - 2 * CHART_PAD) / N;
// Masadaki açı: birinci filozof tepede, saat yönünde. Çatal i, filozof i ile i + 1 arasındadır.
export const seatAngle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
export const forkAngle = (f: number) => seatAngle(f) + Math.PI / N;
// Kural satırları; anahtarlar metin dosyasındadır.
export const RULES: Readonly<Record<Strategy, readonly string[]>> = {
  saf: ['solAl', 'sagAl', 'ye', 'birak'],
  sira: ['kucukAl', 'buyukAl', 'ye', 'birak'],
  garson: ['garsonBekle', 'solAl', 'sagAl', 'ye', 'birakGarson'],
  ikisi: ['ikisiAl', 'degilseBekle', 'ye', 'birak'],
};

// Deneyin adım metni; anahtarlar src/i18n/filozof-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const { w, who } = longestWait(r);
  const vars = { n: r.ticks.length, m: r.maxEating, w, f: who + 1, s: SEATS };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir'), part(`hazir-${p.strategy}`, vars), part(`hazir-${p.start}`)] };
  if (r.outcome === 'kilitlenme') return { title: part('b-calisma'), body: [part('sonuc-kilitlenme', vars)] };
  return { title: part('b-calisma'), body: [part('sonuc-tamam', vars), part(`neden-${p.strategy}`, vars)] };
}

export interface FilozofLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): FilozofLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
