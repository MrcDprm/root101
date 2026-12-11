import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Çekirdek mimarileri. Monolitik çekirdekte dosya sistemi, ağ yığını ve sürücüler çekirdek alanında, aynı adres
// alanında çalışır; biri ötekini doğrudan işlev olarak çağırır. Mikroçekirdekte bunlar kullanıcı alanında ayrı
// süreçlerdir; çekirdekte yalnız süreçler arası mesajlaşma, zamanlayıcı ve bellek yönetimi kalır. Her istek mesaj olarak
// çekirdekten geçer ve her geçiş bir kip değişimidir. Bunun karşılığı yalıtımdır: mikroçekirdekte çöken bir sürücü
// yeniden başlatılır, monolitik çekirdekte çöken sürücü en kötü durumda bütün sistemi durdurur. Benzetim bu en kötü
// durumu gösterir; Linux'ta bozuk bir sürücü çoğunlukla bir oops üretir ve panik her zaman gelmez.

export const ARCHS = ['monolitik', 'mikro'] as const;
export type Arch = (typeof ARCHS)[number];
export const EVENTS = ['oku', 'gonder', 'cokme'] as const;
export type Event = (typeof EVENTS)[number];
export const COMPONENTS = ['uygulama', 'dosya', 'ag', 'disk', 'kart', 'cekirdek'] as const;
export type Component = (typeof COMPONENTS)[number];
export type Band = 'kullanici' | 'cekirdek';

// Her parçanın hangi alanda durduğu; uygulama her zaman kullanıcı alanında, çekirdeğin özü her zaman çekirdek alanında.
export const bandOf = (arch: Arch, c: Component): Band => (c === 'uygulama' ? 'kullanici' : c === 'cekirdek' ? 'cekirdek' : arch === 'monolitik' ? 'cekirdek' : 'kullanici');

export interface Params {
  readonly arch: Arch;
  readonly event: Event;
}
export const ALL_PARAMS: readonly Params[] = ARCHS.flatMap((arch) => EVENTS.map((event) => ({ arch, event })));

// İsteğin uğradığı parçalar sırayla. Mikroçekirdekte her mesaj çekirdekten geçer. Çökmede disk sürücüsü isteği alınca
// çöker; mikroçekirdekte çekirdek çöküşü kullanıcı alanındaki yeniden başlatma sunucusuna bildirir, sunucu yeni bir
// sürücü başlatır ve istek sürer. MINIX 3'te bu sunucuya reincarnation server denir.
export const PATH: Readonly<Record<Arch, Readonly<Record<Event, readonly Component[]>>>> = {
  monolitik: {
    oku: ['uygulama', 'dosya', 'disk', 'dosya', 'uygulama'],
    gonder: ['uygulama', 'ag', 'kart', 'ag', 'uygulama'],
    cokme: ['uygulama', 'dosya', 'disk'],
  },
  mikro: {
    oku: ['uygulama', 'cekirdek', 'dosya', 'cekirdek', 'disk', 'cekirdek', 'dosya', 'cekirdek', 'uygulama'],
    gonder: ['uygulama', 'cekirdek', 'ag', 'cekirdek', 'kart', 'cekirdek', 'ag', 'cekirdek', 'uygulama'],
    cokme: ['uygulama', 'cekirdek', 'dosya', 'cekirdek', 'disk', 'cekirdek', 'disk', 'cekirdek', 'dosya', 'cekirdek', 'uygulama'],
  },
};
// Yolda sürücünün çöktüğü durak; ondan sonraki ikinci durakta mikroçekirdek sürücüyü yeniden başlatmıştır.
export const CRASH_AT: Readonly<Record<Arch, number>> = { monolitik: 2, mikro: 4 };

export type Result = 'okundu' | 'gonderildi' | 'panik' | 'kurtarildi';
export interface Outcome {
  readonly result: Result;
  // Kullanıcı alanıyla çekirdek alanı arasındaki geçişlerin sayısı.
  readonly crossings: number;
  // Mikroçekirdekte çekirdekten geçen mesajlar; monolitikte parçalar birbirini doğrudan çağırır.
  readonly messages: number;
}
export const crossingsUntil = (p: Params, arrived: number) => {
  const path = PATH[p.arch][p.event];
  let n = 0;
  for (let i = 1; i <= Math.min(arrived, path.length - 1); i++) if (bandOf(p.arch, path[i - 1]!) !== bandOf(p.arch, path[i]!)) n++;
  return n;
};
export const messagesUntil = (p: Params, arrived: number) => PATH[p.arch][p.event].slice(1, arrived + 1).filter((c) => c === 'cekirdek').length;
export function outcome(p: Params): Outcome {
  const n = PATH[p.arch][p.event].length - 1;
  const result: Result = p.event === 'cokme' ? (p.arch === 'monolitik' ? 'panik' : 'kurtarildi') : p.event === 'oku' ? 'okundu' : 'gonderildi';
  return { result, crossings: crossingsUntil(p, n), messages: messagesUntil(p, n) };
}

export type Show = 'bos' | 'istek';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { arch: 'monolitik', event: 'oku' } },
  { id: 'monolitik', show: 'istek', p: { arch: 'monolitik', event: 'oku' } },
  { id: 'mikro', show: 'istek', p: { arch: 'mikro', event: 'oku' } },
  { id: 'cokme-monolitik', show: 'istek', p: { arch: 'monolitik', event: 'cokme' } },
  { id: 'cokme-mikro', show: 'istek', p: { arch: 'mikro', event: 'cokme' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'istek', show: 'istek', p },
];

export const STEP_MS = 5500;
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

// İstek adımın yüzde 5'inde yola çıkar, yüzde 85'inde varır; duraklar arası süreler eşittir.
export const START = 0.05;
export const END = 0.85;
export function visible(stage: Stage, q: number) {
  const p = stage.p;
  const path = PATH[p.arch][p.event];
  const hops = path.length - 1;
  if (stage.show === 'bos') return { token: null, arrived: 0, crossings: 0, messages: 0, crashed: false, panic: false, restarted: false, done: false };
  const t = clamp01((q - START) / (END - START)) * hops;
  const arrived = Math.min(hops, Math.floor(t));
  const crashAt = p.event === 'cokme' ? CRASH_AT[p.arch] : null;
  const crashed = crashAt !== null && arrived >= crashAt;
  const panic = crashed && p.arch === 'monolitik';
  return {
    // Yoldaki istek: iki durak arasında; panikte durur, varınca kaybolur.
    token: panic || t >= hops ? null : { from: path[arrived]!, to: path[arrived + 1]!, frac: t - arrived },
    arrived,
    crossings: crossingsUntil(p, arrived),
    messages: messagesUntil(p, arrived),
    crashed,
    panic,
    restarted: crashAt !== null && p.arch === 'mikro' && arrived >= crashAt + 2,
    done: t >= hops,
  };
}

export type Box = readonly [number, number, number, number];
export interface MimariLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // İki bant: üstte kullanıcı alanı, altta çekirdek alanı. Her bantta dört sütun ve iki sıra parça vardır.
  readonly user: Box;
  readonly kernel: Box;
  readonly labelH: number;
  readonly pad: number;
  readonly gap: number;
  readonly statsY: number;
  readonly footY: number;
}
export const MIMARI_WIDE: MimariLayout = {
  width: 600,
  height: 400,
  font: 13,
  user: [14, 586, 14, 166],
  kernel: [14, 586, 178, 330],
  labelH: 22,
  pad: 10,
  gap: 12,
  statsY: 356,
  footY: 386,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const MIMARI_NARROW: MimariLayout = {
  width: 400,
  height: 290,
  font: 11,
  user: [8, 392, 8, 122],
  kernel: [8, 392, 130, 244],
  labelH: 17,
  pad: 6,
  gap: 6,
  statsY: 262,
  footY: 282,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Bir parçanın kutusu: bandı, sütunu, sırası ve kaç sütun kapladığı.
const SLOT: Readonly<Record<Arch, Readonly<Record<Component, readonly [number, number, number, 1 | 2]>>>> = {
  // [sütun, sütun sayısı, sıra, sıra sayısı]
  monolitik: { uygulama: [0, 1, 0, 2], dosya: [0, 1, 0, 1], ag: [1, 1, 0, 1], disk: [0, 1, 1, 1], kart: [1, 1, 1, 1], cekirdek: [2, 2, 0, 2] },
  mikro: { uygulama: [0, 1, 0, 2], dosya: [1, 1, 0, 1], ag: [2, 1, 0, 1], disk: [1, 1, 1, 1], kart: [2, 1, 1, 1], cekirdek: [0, 4, 0, 2] },
};
export function boxOf(v: MimariLayout, arch: Arch, c: Component): Box {
  const band = bandOf(arch, c) === 'kullanici' ? v.user : v.kernel;
  const [col, span, row, rows] = SLOT[arch][c];
  const x0 = band[0] + v.pad;
  const colW = (band[1] - band[0] - 2 * v.pad - 3 * v.gap) / 4;
  const y0 = band[2] + v.labelH;
  const rowH = (band[3] - y0 - v.pad - v.gap) / 2;
  const left = x0 + col * (colW + v.gap);
  const top = y0 + row * (rowH + v.gap);
  return [left, left + span * colW + (span - 1) * v.gap, top, top + rows * rowH + (rows - 1) * v.gap];
}
export const centerOf = (b: Box) => [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2] as const;

// Deneyin adım metni; anahtarlar src/i18n/mimari-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  const vars = { k: o.crossings, m: o.messages };
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.arch}`), part(`olay-${p.event}`)] };
  return { title: part('b-istek'), body: [part(`yol-${p.arch}-${p.event}`, vars), part(`r-${o.result}`, vars)] };
}

export interface MimariLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): MimariLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
