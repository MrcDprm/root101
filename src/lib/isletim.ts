import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İşletim sistemi ne yapar. Uygulamalar donanıma doğrudan değil, işletim sistemi üzerinden ulaşır. İşletim sistemi üç iş
// yapar: donanımı soyutlar, yani dosya adını disk bloğuna, şarkıyı ses kartının komutlarına çevirir; kaynakları paylaştırır,
// yani işlemciyi dilimlere böler ve belleği bölgelere ayırır; uygulamaları birbirinden korur, yani bir uygulamanın
// başkasının belleğini okumasını durdurur.
//
// Sahnede üç uygulama, işletim sisteminin dört parçası ve dört donanım vardır. Bir uygulama bir istek gönderir; istek
// ilgili parçadan geçip donanıma iner. İşletim sistemi kapatılırsa istek donanıma doğrudan gider.

export const APPS = ['tarayici', 'muzik', 'editor'] as const;
export type App = (typeof APPS)[number];
export const REQUESTS = ['kaydet', 'cal', 'bellek', 'komsu', 'islemci'] as const;
export type Request = (typeof REQUESTS)[number];
// İşletim sisteminin parçaları ve donanım aynı sırada; parça k, donanım k'nin üstündedir.
export const MANAGERS = ['zamanlayici', 'bellek', 'dosya', 'surucu'] as const;
export type Manager = (typeof MANAGERS)[number];
export const HARDWARE = ['cpu', 'ram', 'disk', 'ses'] as const;
export type Hardware = (typeof HARDWARE)[number];

// Her isteğin geçtiği parça ve indiği donanım.
export const ROUTE: Readonly<Record<Request, { readonly manager: Manager; readonly hw: Hardware }>> = {
  kaydet: { manager: 'dosya', hw: 'disk' },
  cal: { manager: 'surucu', hw: 'ses' },
  bellek: { manager: 'bellek', hw: 'ram' },
  komsu: { manager: 'bellek', hw: 'ram' },
  islemci: { manager: 'zamanlayici', hw: 'cpu' },
};
export const columnOf = (r: Request) => HARDWARE.indexOf(ROUTE[r].hw);
// Belleği okunmak istenen komşu uygulama: listede bir sonraki.
export const neighbor = (a: App): App => APPS[(APPS.indexOf(a) + 1) % APPS.length] as App;

export interface Params {
  readonly app: App;
  readonly req: Request;
  // İşletim sistemi var mı; yoksa uygulama donanımla doğrudan konuşur.
  readonly os: boolean;
}

// İsteğin sonucu. İşletim sistemiyle: yapıldı, paylaşıldı ya da engellendi. Onsuz: doğrudan yapıldı ama uygulama donanımı
// kendisi bilmeli, komşunun belleği sızdı ya da işlemci tek uygulamada kaldı.
export type Result = 'yapildi' | 'paylasildi' | 'engellendi' | 'dogrudan' | 'sizdi' | 'tekel';
export function result(p: Params): Result {
  if (p.req === 'komsu') return p.os ? 'engellendi' : 'sizdi';
  if (p.req === 'islemci') return p.os ? 'paylasildi' : 'tekel';
  return p.os ? 'yapildi' : 'dogrudan';
}
export type Tone = 'iyi' | 'uyari' | 'kotu';
export const TONE: Readonly<Record<Result, Tone>> = {
  yapildi: 'iyi',
  paylasildi: 'iyi',
  engellendi: 'iyi',
  dogrudan: 'uyari',
  sizdi: 'kotu',
  tekel: 'kotu',
};

export const ALL_PARAMS: readonly Params[] = APPS.flatMap((app) => REQUESTS.flatMap((req) => [true, false].map((os) => ({ app, req, os }))));

export type Show = 'bos' | 'istek';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const BASE: Params = { app: 'editor', req: 'kaydet', os: true };
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: BASE },
  { id: 'soyutlama', show: 'istek', p: BASE },
  { id: 'aygit', show: 'istek', p: { app: 'muzik', req: 'cal', os: true } },
  { id: 'paylasim', show: 'istek', p: { app: 'tarayici', req: 'islemci', os: true } },
  { id: 'koruma', show: 'istek', p: { app: 'tarayici', req: 'komsu', os: true } },
  { id: 'isletimsiz', show: 'istek', p: { app: 'tarayici', req: 'komsu', os: false } },
  { id: 'tekel', show: 'istek', p: { app: 'tarayici', req: 'islemci', os: false } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'istek', show: 'istek', p },
];

export const STEP_MS = 4000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// Adımın içindeki sıra: istek uygulamadan parçaya, parçadan donanıma iner; sonra donanımda sonuç, en son alt satır.
// İşletim sistemi yokken istek aynı sürede doğrudan donanıma iner.
export const DOWN1 = 0.3;
export const DOWN2 = 0.55;
export const HW_AT = 0.6;
export const RESULT_AT = 0.75;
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

// Sahne o anda neyi gösterir. Paket yolun hangi kısmında, parça yanıyor mu, donanımda sonuç ve alt satırda sonuç var mı.
export function visible(show: Show, os: boolean, q: number) {
  const on = show === 'istek';
  const t = on ? q : 0;
  return {
    // Yol iki parçalıdır: uygulamadan parçaya ve parçadan donanıma. İşletim sistemi yoksa tek parça.
    leg1: on && t < DOWN1 && os ? t / DOWN1 : null,
    leg2: on && t >= DOWN1 && t < DOWN2 && os ? (t - DOWN1) / (DOWN2 - DOWN1) : null,
    direct: on && t < DOWN2 && !os ? t / DOWN2 : null,
    manager: on && os && t >= DOWN1,
    hw: on && t >= HW_AT,
    result: on && t >= RESULT_AT,
  };
}

export type Box = readonly [number, number, number, number];
export interface IsletimLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Uygulama sırası, işletim sistemi bandı ve donanım sırası.
  readonly apps: Box;
  readonly os: Box;
  readonly hw: Box;
  // Aynı sıradaki kutular arasındaki boşluk.
  readonly gap: number;
  // Bandın içindeki parça kutularının yüksekliği.
  readonly chipH: number;
  readonly footY: number;
}
export const ISLETIM_WIDE: IsletimLayout = {
  width: 600,
  height: 400,
  font: 13,
  apps: [14, 586, 14, 84],
  os: [14, 586, 132, 216],
  hw: [14, 586, 262, 360],
  gap: 12,
  chipH: 30,
  footY: 386,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const ISLETIM_NARROW: IsletimLayout = {
  width: 400,
  height: 288,
  font: 11,
  apps: [8, 392, 8, 58],
  os: [8, 392, 90, 152],
  hw: [8, 392, 184, 258],
  gap: 6,
  chipH: 22,
  footY: 279,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Bir sıradaki n kutudan k.'sı: x0 ve x1.
export const cell = (box: Box, n: number, k: number, gap: number): readonly [number, number] => {
  const w = (box[1] - box[0] - gap * (n - 1)) / n;
  const x0 = box[0] + k * (w + gap);
  return [x0, x0 + w];
};
// Bandın içindeki parça kutusu: donanım sütunuyla aynı x, bandın altına yakın.
export const chipBox = (v: IsletimLayout, k: number): Box => {
  const [x0, x1] = cell(v.os, MANAGERS.length, k, v.gap);
  const pad = v.width < 500 ? 2 : 10;
  const y1 = v.os[3] - (v.width < 500 ? 6 : 10);
  return [x0 + pad, x1 - pad, y1 - v.chipH, y1];
};

// Deneyin adım metni; anahtarlar src/i18n/isletim-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  // Komşunun adı cümle ortasında geçer; İngilizcede küçük harfle başlar.
  const vars = { a: `@${p.app}`, n: `@n-${neighbor(p.app)}` };
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(p.os ? 'hazir-var' : 'hazir-yok')] };
  return { title: part('b-istek'), body: [part(`r-${p.req}`, vars), part(`s-${p.req}-${p.os ? 'var' : 'yok'}`, vars)] };
}

export interface IsletimLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): IsletimLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
