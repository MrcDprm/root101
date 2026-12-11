import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Önyükleme. Güç verilince işlemci yazılımın, bugün UEFI'nin ilk komutunu çalıştırır. UEFI donanımı sınar, EFI
// bölümündeki önyükleyiciyi bulur ve çalıştırır. Önyükleyici, Linux'ta GRUB, çekirdeği ve initramfs'i belleğe alır.
// Çekirdek donanımı kurar ve ilk kullanıcı sürecini, PID 1'i başlatır; bugün bu çoğunlukla systemd'dir. systemd
// servisleri açar ve giriş ekranı gelir.
//
// Güvenli Önyükleme açıksa UEFI önyükleyiciyi çalıştırmadan önce imzasını denetler; önyükleyici de çekirdeğin imzasını
// denetler. Denetim çekirdekte biter: initramfs ve systemd imza zincirinin dışındadır. Gerçekte UEFI önce Microsoft
// imzalı shim'i denetler, shim de GRUB'u; benzetim bu ara adımı önyükleyici aşamasına katar. İmzası tutmayan kod çalıştırılmaz. Kapalıysa denetim yapılmaz ve değiştirilmiş bir önyükleyici çekirdekten
// önce, fark edilmeden çalışır.

export const STAGES = ['guc', 'uefi', 'onyukleyici', 'cekirdek', 'init', 'giris'] as const;
export type BootStage = (typeof STAGES)[number];
export const LOADERS = ['imzali', 'degistirilmis', 'yok'] as const;
export type Loader = (typeof LOADERS)[number];
export const SECURE = ['acik', 'kapali'] as const;
export type Secure = (typeof SECURE)[number];

export interface Params {
  readonly secure: Secure;
  readonly loader: Loader;
}
export const ALL_PARAMS: readonly Params[] = SECURE.flatMap((secure) => LOADERS.map((loader) => ({ secure, loader })));

export type Result = 'acildi' | 'ihlal' | 'aygit-yok' | 'ele-gecirildi';
export type Check = 'gecerli' | 'gecersiz' | 'denetlenmedi' | 'yok';
export interface Outcome {
  readonly result: Result;
  // Açılışın durduğu aşama; açılış tamamlanırsa yoktur.
  readonly stopAt: number | null;
  // UEFI'nin önyükleyiciyi, önyükleyicinin çekirdeği denetlemesi. Önyükleyiciye gelinmezse çekirdek denetimi yoktur.
  readonly loaderCheck: Check;
  readonly kernelCheck: Check | null;
}
const UEFI = STAGES.indexOf('uefi');
const LOADER = STAGES.indexOf('onyukleyici');
export function outcome(p: Params): Outcome {
  const on = p.secure === 'acik';
  if (p.loader === 'yok') return { result: 'aygit-yok', stopAt: UEFI, loaderCheck: 'yok', kernelCheck: null };
  if (p.loader === 'degistirilmis') {
    // İmza tutmazsa UEFI önyükleyiciyi hiç çalıştırmaz; açılış UEFI aşamasında durur.
    if (on) return { result: 'ihlal', stopAt: UEFI, loaderCheck: 'gecersiz', kernelCheck: null };
    return { result: 'ele-gecirildi', stopAt: null, loaderCheck: 'denetlenmedi', kernelCheck: 'denetlenmedi' };
  }
  return { result: 'acildi', stopAt: null, loaderCheck: on ? 'gecerli' : 'denetlenmedi', kernelCheck: on ? 'gecerli' : 'denetlenmedi' };
}

export type Show = 'bos' | 'acilis';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
  // Adımın oynattığı ilerleyiş aralığı, 0 ile 6 arası; her aşama bir birimdir.
  readonly from: number;
  readonly to: number;
}
const NORMAL: Params = { secure: 'acik', loader: 'imzali' };
const phase = (id: BootStage): Stage => {
  const k = STAGES.indexOf(id);
  return { id, show: 'acilis', p: NORMAL, from: k, to: k + 1 };
};
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: NORMAL, from: 0, to: 0 },
  ...STAGES.map(phase),
  { id: 'imza', show: 'acilis', p: { secure: 'acik', loader: 'degistirilmis' }, from: 0, to: 6 },
  { id: 'kapali', show: 'acilis', p: { secure: 'kapali', loader: 'degistirilmis' }, from: 0, to: 6 },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p, from: 0, to: 0 },
  { id: 'acilis', show: 'acilis', p, from: 0, to: 6 },
];

export const STEP_MS = 5000;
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

// Bir aşamanın o anki durumu: henüz gelinmedi, çalışıyor, bitti, açılış burada durdu ya da hiç gelinmeyecek.
export type State = 'bekliyor' | 'calisiyor' | 'bitti' | 'durdu' | 'atlandi';
// Aşama k, ilerleyiş k'yı geçince çalışmaya başlar ve k + 0,7'de biter. Açılış durursa o aşama k + 0,5'te durur.
export const DONE_AT = 0.7;
export const STOP_AT = 0.5;
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'acilis';
  const pos = on ? stage.from + (stage.to - stage.from) * q : 0;
  const o = outcome(stage.p);
  const stopped = o.stopAt !== null && pos >= o.stopAt + STOP_AT;
  const states = STAGES.map((_, k): State => {
    if (o.stopAt !== null && k > o.stopAt) return stopped ? 'atlandi' : 'bekliyor';
    if (o.stopAt === k && stopped) return 'durdu';
    if (!on || pos <= k) return 'bekliyor';
    return pos >= k + DONE_AT ? 'bitti' : 'calisiyor';
  });
  return {
    pos,
    states,
    stopped,
    // Önyükleyicinin imzası UEFI aşamasının ortasında, çekirdeğin imzası önyükleyici aşamasının ortasında denetlenir.
    loaderCheck: on && pos > UEFI + 0.4 ? o.loaderCheck : null,
    kernelCheck: on && o.kernelCheck !== null && pos > LOADER + 0.4 ? o.kernelCheck : null,
    // Değiştirilmiş önyükleyici çalışınca kutusu işaretlenir; ekranda bir şey görünmez. İmzası tutmazsa denetim anında
    // reddedilmiş olarak işaretlenir ve hiç çalışmaz.
    tampered: on && stage.p.loader === 'degistirilmis' && o.stopAt === null && pos > LOADER,
    rejected: on && o.loaderCheck === 'gecersiz' && pos > UEFI + 0.4,
    // Ekrana yazılan satırlar: biten her aşama bir satır, açılış durunca hata satırı.
    lines: states.filter((s) => s === 'bitti').length,
    done: on && states.every((s) => s === 'bitti'),
  };
}

export type Box = readonly [number, number, number, number];
export interface OnyuklemeLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Üstte iki sıra halinde altı aşama; altta solda Güvenli Önyükleme, sağda ekran.
  readonly chain: readonly [number, number];
  readonly rows: readonly [readonly [number, number], readonly [number, number]];
  readonly gap: number;
  readonly secure: Box;
  readonly screen: Box;
  readonly lineH: number;
  readonly screenLineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const ONYUKLEME_WIDE: OnyuklemeLayout = {
  width: 600,
  height: 400,
  font: 13,
  chain: [14, 586],
  rows: [
    [14, 78],
    [110, 174],
  ],
  gap: 28,
  secure: [14, 250, 196, 362],
  screen: [262, 586, 196, 362],
  lineH: 24,
  screenLineH: 20,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const ONYUKLEME_NARROW: OnyuklemeLayout = {
  width: 400,
  height: 290,
  font: 11,
  chain: [8, 392],
  rows: [
    [8, 52],
    [76, 120],
  ],
  gap: 14,
  secure: [8, 180, 134, 264],
  screen: [188, 392, 134, 264],
  lineH: 18,
  screenLineH: 15,
  pad: 8,
  footY: 282,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: OnyuklemeLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
export function stageBox(v: OnyuklemeLayout, k: number): Box {
  const col = k % 3;
  const [y0, y1] = v.rows[k < 3 ? 0 : 1];
  const w = (v.chain[1] - v.chain[0] - 2 * v.gap) / 3;
  const x0 = v.chain[0] + col * (w + v.gap);
  return [x0, x0 + w, y0, y1];
}

// Deneyin adım metni; anahtarlar src/i18n/onyukleme-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.secure}`), part(`loader-${p.loader}`)] };
  return { title: part('b-acilis'), body: [part(`r-${o.result}`)] };
}

export interface OnyuklemeLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): OnyuklemeLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
