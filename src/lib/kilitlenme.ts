import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Kilitlenme. Bir süreç kümesindeki her süreç, yine o kümedeki başka bir sürecin tuttuğu kaynağı bekliyorsa hiçbiri
// ilerleyemez. Coffman'a göre kilitlenme için dört koşul birlikte gerekir:
//   karşılıklı dışlama: kaynağı aynı anda tek süreç kullanır.
//   tut ve bekle: süreç elindekini bırakmadan yenisini bekler.
//   el koyma yok: tutulan kaynak süreçten zorla alınamaz.
//   döngüsel bekleme: bekleme ilişkileri bir döngü kurar.
// Biri kırılırsa kilitlenme olamaz. Kaynak atama grafiğinde süreçten kaynağa ok istek, kaynaktan sürece ok atamadır;
// her kaynağın tek örneği varsa grafikte döngü kilitlenme demektir.
//
// Sahnede üç süreç ikişer kaynak ister: P1 R1 ve R2, P2 R2 ve R3, P3 R3 ve R1. Hepsi aynı anda başlar. Zincir
// senaryosunda P3 yalnız R3 ister; bekleme zinciri olur ama döngü olmaz.

export const RULES = ['yok', 'tut', 'elkoy', 'sira'] as const;
export type Rule = (typeof RULES)[number];
export const SCENARIOS = ['dongu', 'zincir'] as const;
export type Scenario = (typeof SCENARIOS)[number];
export const PROCS = [0, 1, 2] as const;
export const RES = [0, 1, 2] as const;
// Her sürecin istediği kaynaklar, istek sırasıyla.
export const NEEDS: Readonly<Record<Scenario, readonly (readonly number[])[]>> = {
  dongu: [
    [0, 1],
    [1, 2],
    [2, 0],
  ],
  zincir: [[0, 1], [1, 2], [2]],
};
// İki kaynağı aldıktan sonraki iş süresi, adım.
export const WORK = 2;
// El koymada geri çekilen sürecin yeniden denemeden önce beklediği adım; eşit olsaydı süreçler hep aynı anda denerdi.
export const BACKOFF = [1, 2, 3] as const;

export interface Params {
  readonly rule: Rule;
  readonly scenario: Scenario;
}
export const ALL_PARAMS: readonly Params[] = RULES.flatMap((rule) => SCENARIOS.map((scenario) => ({ rule, scenario })));

// al: kaynak aldı. al2: iki kaynağı birden aldı. bekle: kaynak bekliyor. birak: el koymada elindekini bıraktı.
// geri: yeniden denemeden önce bekliyor. is: çalışıyor, son adımda bırakır.
export type Act = 'al' | 'al2' | 'bekle' | 'birak' | 'geri' | 'is';
export type Outcome = 'tamam' | 'kilitlenme';

export interface Snapshot {
  // Her kaynağı tutan süreç ve her sürecin beklediği kaynak.
  readonly owner: readonly (number | null)[];
  readonly wants: readonly (number | null)[];
  readonly done: readonly boolean[];
}
export interface Tick {
  readonly acts: readonly (Act | null)[];
  readonly after: Snapshot;
}
export interface Run {
  readonly ticks: readonly Tick[];
  readonly initial: Snapshot;
  readonly outcome: Outcome;
  // Kilitlenmede döngüdeki süreçler, sırasıyla.
  readonly cycle: readonly number[];
  readonly releases: number;
  readonly waits: number;
}

// İstek sırası: döngüsel beklemeyi kırmak için kaynaklar küçük numaradan büyüğe istenir.
export const orderOf = (p: Params, i: number): readonly number[] => {
  const need = NEEDS[p.scenario][i]!;
  return p.rule === 'sira' ? [...need].sort((a, b) => a - b) : need;
};

// Bekleme grafiğinde döngü: süreç, beklediği kaynağın sahibine bağlanır.
export function findCycle(owner: readonly (number | null)[], wants: readonly (number | null)[]): number[] {
  for (const start of PROCS) {
    const path: number[] = [];
    let at: number | null = start;
    while (at !== null && !path.includes(at)) {
      path.push(at);
      const r: number | null = wants[at] ?? null;
      at = r === null ? null : (owner[r] ?? null);
    }
    if (at !== null) return path.slice(path.indexOf(at));
  }
  return [];
}

type Phase = 'al' | 'is' | 'geri' | 'bitti';

export function simulate(p: Params): Run {
  const owner: (number | null)[] = RES.map(() => null);
  const wants: (number | null)[] = PROCS.map(() => null);
  const phase: Phase[] = PROCS.map(() => 'al');
  const pc: number[] = PROCS.map(() => 0);
  const workLeft: number[] = PROCS.map(() => WORK);
  const backLeft: number[] = PROCS.map(() => 0);
  const ticks: Tick[] = [];
  let releases = 0;
  let waits = 0;
  let cycle: number[] = [];
  const snapshot = (): Snapshot => ({ owner: [...owner], wants: [...wants], done: phase.map((x) => x === 'bitti') });
  const initial = snapshot();
  for (let guard = 0; guard < 40 && phase.some((x) => x !== 'bitti'); guard++) {
    const start = [...owner];
    const claimed = new Set<number>();
    const free = (r: number) => start[r] === null && !claimed.has(r);
    const released: number[] = [];
    const acts: (Act | null)[] = PROCS.map(() => null);
    for (const i of PROCS) {
      const order = orderOf(p, i);
      if (phase[i] === 'bitti') continue;
      if (phase[i] === 'geri') {
        acts[i] = 'geri';
        backLeft[i]!--;
        if (backLeft[i] === 0) phase[i] = 'al';
        continue;
      }
      if (phase[i] === 'is') {
        acts[i] = 'is';
        workLeft[i]!--;
        if (workLeft[i] === 0) {
          for (const r of order) released.push(r);
          phase[i] = 'bitti';
        }
        continue;
      }
      if (p.rule === 'tut') {
        // Tut ve bekle kırılır: hepsi boşsa hepsini birden al, değilse hiçbirini tutmadan bekle.
        if (order.every(free)) {
          for (const r of order) {
            claimed.add(r);
            owner[r] = i;
          }
          wants[i] = null;
          acts[i] = order.length > 1 ? 'al2' : 'al';
          phase[i] = 'is';
        } else {
          wants[i] = order.find((r) => !free(r)) ?? null;
          acts[i] = 'bekle';
          waits++;
        }
        continue;
      }
      const r = order[pc[i]!]!;
      if (free(r)) {
        claimed.add(r);
        owner[r] = i;
        wants[i] = null;
        acts[i] = 'al';
        pc[i]!++;
        if (pc[i] === order.length) phase[i] = 'is';
      } else if (p.rule === 'elkoy' && pc[i]! > 0) {
        // El koyma: istediği kaynak doluysa elindekini bırakır, bir süre bekleyip baştan dener.
        for (const h of order.slice(0, pc[i])) released.push(h);
        pc[i] = 0;
        wants[i] = null;
        acts[i] = 'birak';
        releases++;
        backLeft[i] = BACKOFF[i]!;
        phase[i] = 'geri';
      } else {
        wants[i] = r;
        acts[i] = 'bekle';
        waits++;
      }
    }
    for (const r of released) owner[r] = null;
    ticks.push({ acts, after: snapshot() });
    cycle = findCycle(owner, wants);
    if (cycle.length > 0) break;
  }
  return { ticks, initial, outcome: cycle.length > 0 ? 'kilitlenme' : 'tamam', cycle, releases, waits };
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (rule: Rule, scenario: Scenario): Params => ({ rule, scenario });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'dongu') },
  { id: 'kilit', show: 'calisma', p: P('yok', 'dongu') },
  { id: 'zincir', show: 'calisma', p: P('yok', 'zincir') },
  { id: 'tut', show: 'calisma', p: P('tut', 'dongu') },
  { id: 'elkoy', show: 'calisma', p: P('elkoy', 'dongu') },
  { id: 'sira', show: 'calisma', p: P('sira', 'dongu') },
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

// Bekleme zinciri: bir süreçten başlayıp beklediği kaynağın sahibine giderek en uzun yol. Döngüde ilk süreç sona eklenir.
export function waitChain(s: Snapshot): number[] {
  let best: number[] = [];
  for (const start of PROCS) {
    const path: number[] = [start];
    let at: number = start;
    for (;;) {
      const r = s.wants[at];
      const next = r === null || r === undefined ? null : (s.owner[r] ?? null);
      if (next === null) break;
      path.push(next);
      if (path.indexOf(next) < path.length - 1) break;
      at = next;
    }
    if (path.length > best.length) best = path;
  }
  return best.length > 1 ? best : [];
}

// Coffman koşullarının bu ayardaki durumu: var, kırıldı ya da döngü için olabilir.
export const CONDITIONS = ['dislama', 'tut', 'elkoy', 'dongu'] as const;
export type Condition = (typeof CONDITIONS)[number];
export type CondState = 'var' | 'kirildi' | 'olabilir';
export const condState = (p: Params, c: Condition, cycle: boolean): CondState => {
  if (c === 'dislama') return 'var';
  if (c === 'tut') return p.rule === 'tut' ? 'kirildi' : 'var';
  if (c === 'elkoy') return p.rule === 'elkoy' ? 'kirildi' : 'var';
  return p.rule === 'sira' ? 'kirildi' : cycle ? 'var' : 'olabilir';
};

export type Box = readonly [number, number, number, number];
export interface KilitLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Solda kaynak atama grafiği, sağda Coffman koşulları, altta çizelge ve sonuç satırı.
  readonly graph: Box;
  readonly conds: Box;
  readonly chart: Box;
  readonly result: Box;
  // Grafik: düğümlerin çemberi, süreç dairesi ve kaynak karesinin yarı boyu.
  readonly ring: number;
  readonly proc: number;
  readonly res: number;
  readonly label: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const KILIT_WIDE: KilitLayout = {
  width: 600,
  height: 400,
  font: 13,
  graph: [14, 300, 14, 246],
  conds: [312, 586, 14, 246],
  chart: [14, 586, 256, 336],
  result: [14, 586, 344, 372],
  ring: 86,
  proc: 19,
  res: 15,
  label: 30,
  lineH: 22,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const KILIT_NARROW: KilitLayout = {
  width: 400,
  height: 290,
  font: 11,
  graph: [4, 184, 8, 178],
  conds: [190, 396, 8, 178],
  chart: [4, 396, 184, 246],
  result: [4, 396, 252, 274],
  ring: 62,
  proc: 14,
  res: 11,
  label: 22,
  lineH: 15.5,
  pad: 8,
  footY: 287,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: KilitLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
export const MAX_TICKS = Math.max(...ALL_PARAMS.map((p) => simulate(p).ticks.length));
export const CHART_PAD = 6;
export const cellW = (v: KilitLayout) => (v.chart[1] - v.chart[0] - 2 * CHART_PAD - v.label) / MAX_TICKS;
export const chartRowH = (v: KilitLayout) => (v.chart[3] - v.chart[2] - 2 * CHART_PAD) / PROCS.length;
// Grafikte düğümler bir altıgenin köşelerindedir: P1, R2, P2, R3, P3, R1. Her ok iki komşu köşe arasındadır.
export const procSlot = (i: number) => 2 * i;
export const resSlot = (r: number) => (2 * r + 5) % 6;
export const slotAngle = (k: number) => -Math.PI / 2 + (k * Math.PI) / 3;

// Deneyin adım metni; anahtarlar src/i18n/kilit-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const vars = { n: r.ticks.length, x: r.releases, w: r.waits, c: r.cycle.map((i) => `P${i + 1}`).join(', ') };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir'), part(`hazir-${p.scenario}`), part(`hazir-${p.rule}`)] };
  if (r.outcome === 'kilitlenme') return { title: part('b-calisma'), body: [part('sonuc-kilitlenme', vars)] };
  return { title: part('b-calisma'), body: [part('sonuc-tamam', vars), part(`neden-${p.rule}`, vars)] };
}

export interface KilitLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): KilitLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
