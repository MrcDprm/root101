import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İletim modları: iki cihaz arasındaki hattın hangi yöne veri taşıdığı. Tek yönlü, simplex hatta veri yalnız A'dan B'ye
// gider. Yarım çift yönlü, half duplex hatta iki yön de vardır ama aynı anda tek yön kullanılır; konuşma sırası
// değişirken hat bir süre boş kalır, iki taraf aynı anda gönderirse sinyaller çakışır. Tam çift yönlü, full duplex
// hatta her yönün kendi yolu vardır ve iki taraf aynı anda gönderir.
//
// Benzetimde her çerçeve 1 ms sürer. Yarım çift yönlü hatta bir taraf sırası gelince en çok 2 çerçeve gönderir, sonra
// sıra karşıya geçer; böylece karşı taraf uzun süre beklemez. Yön değişirken hat seçilen geçiş süresi kadar boştur.

export const MODES = ['simplex', 'yarim', 'tam'] as const;
export type Mode = (typeof MODES)[number];
export const LOADS = ['esit', 'onay', 'tek'] as const;
export type Load = (typeof LOADS)[number];
// Her yükte iki tarafın gönderecek çerçeve sayısı: eşit konuşma, veri ve onay, yalnız A.
export const LOAD: Record<Load, { readonly a: number; readonly b: number }> = { esit: { a: 4, b: 4 }, onay: { a: 6, b: 2 }, tek: { a: 6, b: 0 } };
// Yön değiştirme süresi, ms.
export const TURNS = [0.5, 2] as const;
export type Turn = (typeof TURNS)[number];
// Yarım çift yönlü hatta bir sırada gönderilebilen en çok çerçeve.
export const BURST = 2;
export const FRAME_MS = 1;

export type Side = 'a' | 'b';
export interface Send {
  readonly from: Side;
  // Gönderenin kaçıncı çerçevesi, 0'dan.
  readonly n: number;
  readonly start: number;
  readonly end: number;
  readonly ok: boolean;
}
export interface Gap {
  readonly start: number;
  readonly end: number;
}
export interface Plan {
  readonly sends: readonly Send[];
  // Yarım çift yönlü hatta yön değişimleri.
  readonly gaps: readonly Gap[];
  // Tek yönlü hatta B'nin gönderemediği çerçeveler.
  readonly blocked: number;
  readonly finish: number;
}

const own = (from: Side, count: number, at = 0): Send[] => Array.from({ length: count }, (_, n) => ({ from, n, start: at + n * FRAME_MS, end: at + (n + 1) * FRAME_MS, ok: true }));

// Bir modda iki tarafın çerçevelerinin zaman çizelgesi.
export function plan(mode: Mode, load: Load, turn: Turn): Plan {
  const { a, b } = LOAD[load];
  if (mode === 'simplex') return { sends: own('a', a), gaps: [], blocked: b, finish: a * FRAME_MS };
  if (mode === 'tam') return { sends: [...own('a', a), ...own('b', b)], gaps: [], blocked: 0, finish: Math.max(a, b) * FRAME_MS };
  const sends: Send[] = [];
  const gaps: Gap[] = [];
  const left = { a, b };
  const next = { a: 0, b: 0 };
  let t = 0;
  let side: Side = 'a';
  let last: Side | null = null;
  while (left.a + left.b > 0) {
    if (left[side] === 0) side = side === 'a' ? 'b' : 'a';
    if (last !== null && last !== side) {
      gaps.push({ start: t, end: t + turn });
      t += turn;
    }
    const k = Math.min(BURST, left[side]);
    for (let j = 0; j < k; j++) {
      sends.push({ from: side, n: next[side]++, start: t, end: t + FRAME_MS, ok: true });
      t += FRAME_MS;
    }
    left[side] -= k;
    last = side;
    side = side === 'a' ? 'b' : 'a';
  }
  return { sends, gaps, blocked: 0, finish: t };
}

// Kuralsız yarım çift yönlü hat: iki taraf aynı anda gönderir, iki çerçeve de bozulur.
export const collision = (): Plan => ({
  sends: [
    { from: 'a', n: 0, start: 0, end: FRAME_MS, ok: false },
    { from: 'b', n: 0, start: 0, end: FRAME_MS, ok: false },
  ],
  gaps: [],
  blocked: 0,
  finish: FRAME_MS,
});

// Bir tarafın ulaşan çerçeveleri ve sonuncusunun vardığı an; t verilirse o ana kadar olanlar.
export function delivered(p: Plan, from: Side, t = Infinity) {
  const done = p.sends.filter((s) => s.from === from && s.ok && s.end <= t + 1e-9);
  return { n: done.length, last: done.reduce((m, s) => Math.max(m, s.end), 0) };
}
// Gönderilmeyi bekleyen çerçeveler: henüz başlamamış olanlar.
export const waiting = (p: Plan, from: Side, total: number, t: number) => total - p.sends.filter((s) => s.from === from && s.start < t - 1e-9).length;
// Zaman ekseninin ucu: aynı yükte en uzun süren yarım çift yönlü hat, tam sayıya yuvarlanır.
export const axisMax = (load: Load, turn: Turn) => Math.ceil(plan('yarim', load, turn).finish);

// Ayırıcı noktadır, ekranda dile göre çevrilir.
export const numText = (x: number) => `${Number(x.toPrecision(3))}`;

export interface Params {
  readonly mode: Mode;
  readonly load: Load;
  readonly turn: Turn;
}
export type Show = 'bos' | 'gonder' | 'carpisma' | 'karsilastir';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const ESIT: Omit<Params, 'mode'> = { load: 'esit', turn: 0.5 };
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { mode: 'yarim', ...ESIT } },
  { id: 'simplex', show: 'gonder', p: { mode: 'simplex', ...ESIT } },
  { id: 'yarim', show: 'gonder', p: { mode: 'yarim', ...ESIT } },
  { id: 'carpisma', show: 'carpisma', p: { mode: 'yarim', ...ESIT } },
  { id: 'tam', show: 'gonder', p: { mode: 'tam', ...ESIT } },
  { id: 'karsilastir', show: 'karsilastir', p: { mode: 'tam', ...ESIT } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'gonder', show: 'gonder', p },
  { id: 'karsilastir', show: 'karsilastir', p },
];

// Aşamanın planı ve zaman ekseni; çakışma adımı kendi kısa ekseniyle gösterilir.
export const COLLISION_AXIS = 2;
export const stagePlan = (st: Stage): Plan => (st.show === 'carpisma' ? collision() : plan(st.p.mode, st.p.load, st.p.turn));
export const stageAxis = (st: Stage) => (st.show === 'carpisma' ? COLLISION_AXIS : axisMax(st.p.load, st.p.turn));

export const STEP_MS = 3600;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.15;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  readonly fade: number;
  // Zaman imlecinin yolu, 0 ile 1 arası.
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  if (step === 0) return { step, stage, prev: stage, fade: 1, q: 0 };
  return { step, stage, prev, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (1 - FADE)) };
}

export interface ImodLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly labelX: number;
  // Cihazlar: sol üst köşe, genişlik ve yükseklik.
  readonly stationA: readonly [number, number, number, number];
  readonly stationB: readonly [number, number, number, number];
  // Hat: x aralığı, ortası ve iki yönlü hatta iki şeridin arası.
  readonly lane: readonly [number, number, number, number];
  // Zaman çizelgesi: x aralığı, iki satırın ortası ve satır yüksekliği.
  readonly chart: readonly [number, number, number, number, number];
  // Sonuç satırlarının ilki ve satır aralığı.
  readonly result: readonly [number, number];
  // Karşılaştırma çubukları: başlangıç x, bitiş x, ilk satır, satır aralığı.
  readonly bars: readonly [number, number, number, number];
}
export const IMOD_WIDE: ImodLayout = {
  width: 600,
  height: 400,
  font: 13,
  labelX: 14,
  stationA: [14, 44, 104, 96],
  stationB: [482, 44, 104, 96],
  lane: [126, 474, 92, 30],
  chart: [76, 586, 192, 226, 22],
  result: [304, 26],
  bars: [146, 450, 196, 40],
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const IMOD_NARROW: ImodLayout = {
  width: 400,
  height: 286,
  font: 12,
  labelX: 8,
  stationA: [8, 32, 76, 74],
  stationB: [316, 32, 76, 74],
  lane: [92, 308, 69, 22],
  chart: [56, 392, 132, 156, 16],
  result: [212, 20],
  bars: [118, 276, 136, 30],
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/iletimmod-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { mode, load, turn } = stage.p;
  const { a, b } = LOAD[load];
  if (stage.show === 'gonder') {
    const p = plan(mode, load, turn);
    const da = delivered(p, 'a');
    const db = delivered(p, 'b');
    const body: TextPart[] = [part(mode)];
    if (b === 0) body.push(part('sonuc-tek', { a, t: numText(p.finish) }));
    else if (mode === 'simplex') body.push(part('sonuc-simplex', { a, t: numText(da.last), b }));
    else if (mode === 'yarim') body.push(part('sonuc-yarim', { a, ta: numText(da.last), b, tb: numText(db.last), sw: p.gaps.length, turn: numText(turn), t: numText(p.finish) }));
    else body.push(part('sonuc-tam', { a, ta: numText(da.last), b, tb: numText(db.last), t: numText(p.finish) }));
    return { title: part(`b-${mode}`), body };
  }
  const [s, y, t] = MODES.map((m) => numText(plan(m, load, turn).finish));
  const body = [part(b === 0 ? 'karsilastir-tek' : 'karsilastir', { s, y, t, b })];
  if (b > 0) body.push(part('fark', { x: numText(plan('yarim', load, turn).finish / plan('tam', load, turn).finish) }));
  return { title: part('b-karsilastir'), body };
}

export interface ImodLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ImodLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
