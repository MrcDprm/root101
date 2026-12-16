import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Üretici tüketici, sınırlı tampon. Üretici ürettiği öğeyi N yuvalı bir tampona koyar, tüketici tampondan alıp işler.
// Tampon doluysa üretici, boşsa tüketici beklemelidir; tampona aynı anda tek taraf dokunmalıdır. Klasik çözüm üç
// semafordur: bos = N boş yuva sayısı, dolu = 0 dolu yuva sayısı, mutex = 1 tamponun kilidi.
//
//   üretici: wait bos, wait mutex, koy, signal mutex, signal dolu
//   tüketici: wait dolu, wait mutex, al, signal mutex, signal bos
//
// Üretici wait çağrılarının sırasını ters yazarsa, yani önce mutex'i alıp sonra boş yuva beklerse, tampon dolduğunda
// mutex'i tutarak uyur. Tüketici öğe almak için mutex'i bekler ve ikisi sonsuza kadar birbirini bekler.
//
// Sahnede üretici ve tüketici iki ayrı çekirdekte çalışır; her adımda ikisi de bir iş yapar. Sayaçları adımın başındaki
// değerleriyle okurlar; tampona konan öğe bir sonraki adımda alınabilir.

export const SIZES = [1, 2] as const;
export type Size = (typeof SIZES)[number];
export const PACES = ['uretici', 'esit', 'tuketici'] as const;
export type Pace = (typeof PACES)[number];
export const ORDERS = ['dogru', 'ters'] as const;
export type Order = (typeof ORDERS)[number];
// Üretilecek öğe sayısı.
export const ITEMS = 6;
// Hangi taraf hızlıysa: bir öğeyi üretme ve işleme süreleri, adım.
export const DURATION: Readonly<Record<Pace, { readonly make: number; readonly use: number }>> = {
  uretici: { make: 1, use: 3 },
  esit: { make: 2, use: 2 },
  tuketici: { make: 3, use: 1 },
};

export interface Params {
  readonly size: Size;
  readonly pace: Pace;
  readonly order: Order;
}
export const ALL_PARAMS: readonly Params[] = ORDERS.flatMap((order) => PACES.flatMap((pace) => SIZES.map((size) => ({ size, pace, order }))));

// uret: öğeyi üretiyor. koy: tampona koydu. bos: boş yuva bekliyor. kilit: mutex'i bekliyor. al: tampondan aldı.
// isle: öğeyi işliyor. dolu: tamponda öğe bekliyor.
export type Act = 'uret' | 'koy' | 'bos' | 'kilit' | 'al' | 'isle' | 'dolu';
export type Outcome = 'tamam' | 'kilitlenme';

export interface Snapshot {
  // Tampondaki öğelerin numaraları; yuva sırası halkadadır: in koyulacak, out alınacak yuva.
  readonly slots: readonly (number | null)[];
  readonly empty: number;
  readonly full: number;
  // mutex'i adımlar boyunca tutan; doğru sırada kimse tutmaz.
  readonly mutexHeld: boolean;
}
export interface Tick {
  // Üretici ve tüketicinin bu adımda yaptığı iş ve üzerinde çalıştığı öğe.
  readonly producer: Act | null;
  readonly consumer: Act | null;
  readonly made: number | null;
  readonly used: number | null;
  readonly after: Snapshot;
}
export interface Run {
  readonly ticks: readonly Tick[];
  readonly initial: Snapshot;
  readonly outcome: Outcome;
  // Bekleyerek geçen adımlar.
  readonly producerWait: number;
  readonly consumerWait: number;
  readonly maxFull: number;
  // Tüketicinin bitirdiği öğe sayısı.
  readonly done: number;
}

export function simulate(p: Params): Run {
  const { make, use } = DURATION[p.pace];
  const slots: (number | null)[] = Array.from({ length: p.size }, () => null);
  let empty: number = p.size;
  let full = 0;
  let inAt = 0;
  let outAt = 0;
  let mutexHeld = false;
  // Üretici: kaçıncı öğede, üretimin kalan adımı. Tüketici: elindeki öğe ve işlemenin kalan adımı.
  let made = 0;
  let makeLeft = make;
  let holding: number | null = null;
  let useLeft = 0;
  let consumed = 0;
  const ticks: Tick[] = [];
  let producerWait = 0;
  let consumerWait = 0;
  let maxFull = 0;
  const snapshot = (): Snapshot => ({ slots: [...slots], empty, full, mutexHeld });
  const initial = snapshot();
  for (let guard = 0; guard < 60 && consumed < ITEMS; guard++) {
    const startEmpty = empty;
    const startFull = full;
    const startHeld = mutexHeld;
    let pAct: Act | null = null;
    let cAct: Act;
    let pItem: number | null = null;
    let cItem: number | null = null;
    // Üretici.
    if (made < ITEMS) {
      pItem = made + 1;
      if (makeLeft > 0) {
        pAct = 'uret';
        makeLeft--;
      } else if (p.order === 'ters') {
        // Önce mutex, sonra boş yuva: tampon doluysa mutex'i tutarak uyur.
        if (startEmpty > 0) {
          pAct = 'koy';
        } else {
          pAct = 'bos';
          mutexHeld = true;
        }
      } else {
        pAct = startEmpty > 0 ? 'koy' : 'bos';
      }
      if (pAct === 'koy') {
        empty--;
        slots[inAt] = pItem;
        inAt = (inAt + 1) % p.size;
        made++;
        makeLeft = make;
        mutexHeld = false;
      }
    }
    // Tüketici.
    if (holding !== null) {
      cItem = holding;
      cAct = 'isle';
      useLeft--;
      if (useLeft === 0) {
        holding = null;
        consumed++;
      }
    } else if (startFull === 0) {
      cAct = 'dolu';
    } else if (startHeld) {
      cAct = 'kilit';
    } else {
      cAct = 'al';
      holding = slots[outAt]!;
      cItem = holding;
      slots[outAt] = null;
      outAt = (outAt + 1) % p.size;
      full--;
      useLeft = use;
    }
    // signal dolu ve signal bos adımın sonunda görünür.
    if (pAct === 'koy') full++;
    if (cAct === 'al') empty++;
    if (pAct === 'bos') producerWait++;
    if (cAct === 'dolu' || cAct === 'kilit') consumerWait++;
    maxFull = Math.max(maxFull, full);
    ticks.push({ producer: pAct, consumer: cAct, made: pItem, used: cItem, after: snapshot() });
    // Kimse ilerleyemiyorsa: üretici boş yuva, tüketici mutex bekliyor.
    if (pAct === 'bos' && cAct === 'kilit' && mutexHeld) break;
  }
  return { ticks, initial, outcome: consumed < ITEMS ? 'kilitlenme' : 'tamam', producerWait, consumerWait, maxFull, done: consumed };
}

export type Show = 'hazir' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const P = (size: Size, pace: Pace, order: Order): Params => ({ size, pace, order });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: P(2, 'esit', 'dogru') },
  { id: 'esit', show: 'calisma', p: P(2, 'esit', 'dogru') },
  { id: 'hizli', show: 'calisma', p: P(1, 'uretici', 'dogru') },
  { id: 'tampon', show: 'calisma', p: P(2, 'uretici', 'dogru') },
  { id: 'ters', show: 'calisma', p: P(2, 'uretici', 'ters') },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'calisma', show: 'calisma', p },
];

// Adım çok olduğu için bu konuda her adım biraz daha uzun oynar.
export const STEP_MS = 8000;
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
  // Tamamlanan adım sayısı ve son adımın sırası.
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

export type Box = readonly [number, number, number, number];
export interface UreticiLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte üretici kodu, tampon ve tüketici kodu; altta adım çizelgesi ve sonuç.
  readonly producer: Box;
  readonly buffer: Box;
  readonly consumer: Box;
  readonly chart: Box;
  readonly result: Box;
  // Çizelgede satır adlarının genişliği ve bir satırın yüksekliği.
  readonly label: number;
  readonly rowH: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const URETICI_WIDE: UreticiLayout = {
  width: 600,
  height: 400,
  font: 13,
  producer: [14, 182, 14, 180],
  buffer: [194, 406, 14, 180],
  consumer: [418, 586, 14, 180],
  chart: [14, 586, 192, 296],
  result: [14, 586, 308, 372],
  label: 70,
  rowH: 26,
  lineH: 22,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const URETICI_NARROW: UreticiLayout = {
  width: 400,
  height: 290,
  font: 11,
  producer: [4, 132, 8, 124],
  buffer: [138, 262, 8, 124],
  consumer: [268, 396, 8, 124],
  chart: [4, 396, 130, 200],
  result: [4, 396, 208, 256],
  label: 50,
  rowH: 20,
  lineH: 15.5,
  pad: 8,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: UreticiLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
export const MAX_TICKS = Math.max(...ALL_PARAMS.map((p) => simulate(p).ticks.length));
export const cellW = (v: UreticiLayout) => (v.chart[1] - v.chart[0] - 2 * v.pad - v.label) / MAX_TICKS;
// Kod satırları: üreticide wait sırası seçime göre değişir.
export const PRODUCER_CODE = (o: Order) => (o === 'dogru' ? ['make', 'waitEmpty', 'waitMutex', 'put', 'postMutex', 'postFull'] : ['make', 'waitMutex', 'waitEmpty', 'put', 'postMutex', 'postFull']) as readonly string[];
export const CONSUMER_CODE = ['waitFull', 'waitMutex', 'take', 'postMutex', 'postEmpty', 'use'] as const;
// Bir adımda yapılan işin koddaki satırı.
export const producerLine = (a: Act | null, o: Order): number | null =>
  a === 'uret' ? 0 : a === 'koy' ? 3 : a === 'bos' ? PRODUCER_CODE(o).indexOf('waitEmpty') : null;
export const consumerLine = (a: Act | null): number | null => (a === 'dolu' ? 0 : a === 'kilit' ? 1 : a === 'al' ? 2 : a === 'isle' ? 5 : null);

// Deneyin adım metni; anahtarlar src/i18n/uretici-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = simulate(p);
  const vars = { n: r.ticks.length, pw: r.producerWait, cw: r.consumerWait, d: r.done, k: p.size, i: ITEMS };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(p.size === 1 ? 'hazir-tek' : 'hazir', vars), part(`hazir-${p.pace}`), part(`hazir-${p.order}`)] };
  if (r.outcome === 'kilitlenme') return { title: part('b-calisma'), body: [part('sonuc-kilitlenme', vars)] };
  return { title: part('b-calisma'), body: [part('sonuc-tamam', vars), part(r.producerWait > 0 ? 'bekle-uretici' : 'bekle-tuketici', vars)] };
}

export interface UreticiLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): UreticiLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
