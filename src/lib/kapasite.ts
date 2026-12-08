import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Kanal kapasitesi: bir kanaldan saniyede en çok kaç bit geçebileceği. Gürültüsüz kanalda Nyquist sınırı geçerlidir:
// B hertz genişliğindeki kanal saniyede en çok 2B sembol taşır, M seviyeli bir sembol log2 M bit taşır, hız 2B log2 M.
// Seviye sayısı sınırsız artırılamaz, çünkü gürültü komşu seviyeleri birbirine karıştırır. Shannon sınırı gürültülü
// kanalın üst sınırıdır: B log2 1 artı SNR. SNR sinyal gücünün gürültü gücüne oranıdır, desibel olarak 10 log10 SNR.
// Gürültü bandı seviye aralığının yarısını geçmeyecek kadar dar kalırsa seviyeler ayırt edilir; bu, M en çok kök 1 artı
// SNR olduğunda sağlanır ve o noktada Nyquist hızı Shannon sınırına eşit olur.

export const BANDS = ['telefon', 'mhz', 'wifi'] as const;
export type Band = (typeof BANDS)[number];
export const BAND_HZ: Record<Band, number> = { telefon: 3000, mhz: 1e6, wifi: 20e6 };
// Sinyal gürültü oranı, desibel; yok gürültüsüz kanaldır.
export const SNRS = ['yok', 10, 20, 30, 40] as const;
export type Snr = (typeof SNRS)[number];
export const LEVELS = [2, 4, 16, 64] as const;
export type Levels = (typeof LEVELS)[number];

export const snrRatio = (db: number) => 10 ** (db / 10);
export const nyquist = (b: number, m: number) => 2 * b * Math.log2(m);
export const shannon = (b: number, snr: Snr) => (snr === 'yok' ? Infinity : b * Math.log2(1 + snrRatio(snr)));
// Gürültüde ayırt edilebilen en çok seviye.
export const maxLevels = (snr: Snr) => (snr === 'yok' ? Infinity : Math.sqrt(1 + snrRatio(snr)));
// Ulaşılabilen hız: seviyelerin Nyquist hızı ve Shannon sınırının küçüğü.
export const reachable = (b: number, m: number, snr: Snr) => Math.min(nyquist(b, m), shannon(b, snr));

// Seviyeler -1 ile 1 arasında eşit aralıklıdır. Gürültü bandının yarı genişliği, M kök 1 artı SNR olduğunda komşu
// bantlar tam değecek biçimde seçilir.
export const levelAt = (m: number, k: number) => -1 + (2 * k) / (m - 1);
export const noiseHalf = (snr: Snr) => (snr === 'yok' ? 0 : 1 / (maxLevels(snr) - 1));
export const separable = (m: number, snr: Snr) => m <= maxLevels(snr) + 1e-9;

// Belirlenimli sinyal: her denemede aynı semboller ve aynı gürültü çıkar.
function lcg(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return (x + 0.5) / 4294967296;
  };
}
const rnd = lcg(20261208);
export const SYMBOLS = 24;
// Sembol başına bir sayı; M seviyeden birini seçer.
export const SYMBOL_PICKS: readonly number[] = Array.from({ length: SYMBOLS }, () => rnd());
// Her sembolde 4 örnek, normal dağılımlı gürültü.
export const SAMPLES = 4;
export const NOISE: readonly number[] = Array.from({ length: SYMBOLS * SAMPLES }, () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()));
export const symbolLevel = (m: number, n: number) => Math.min(m - 1, Math.floor((SYMBOL_PICKS[n] as number) * m));
// Bir örnekte alınan değer: seviye artı gürültü bandının yarısı ölçeğinde gürültü.
export const sampleAt = (m: number, snr: Snr, n: number, j: number) => levelAt(m, symbolLevel(m, n)) + 0.5 * noiseHalf(snr) * (NOISE[n * SAMPLES + j] as number);

// Hız metni: bit/s, kbit/s ya da Mbit/s; ayırıcı noktadır, ekranda dile göre çevrilir.
export const numText = (x: number) => `${Number(x.toPrecision(3))}`;
export function rateText(bps: number): string {
  if (bps >= 1e6) return `${numText(bps / 1e6)} Mbit/s`;
  if (bps >= 1e3) return `${numText(bps / 1e3)} kbit/s`;
  return `${numText(bps)} bit/s`;
}
export function bandText(hz: number): string {
  if (hz >= 1e6) return `${numText(hz / 1e6)} MHz`;
  return `${numText(hz / 1e3)} kHz`;
}

export interface Params {
  readonly band: Band;
  readonly snr: Snr;
  readonly m: Levels;
}
export type Show = 'bos' | 'nyquist' | 'shannon';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { band: 'telefon', snr: 'yok', m: 2 } },
  { id: 'nyquist', show: 'nyquist', p: { band: 'telefon', snr: 'yok', m: 2 } },
  { id: 'seviye', show: 'nyquist', p: { band: 'telefon', snr: 'yok', m: 16 } },
  { id: 'gurultu', show: 'nyquist', p: { band: 'telefon', snr: 30, m: 16 } },
  { id: 'shannon', show: 'shannon', p: { band: 'telefon', snr: 30, m: 16 } },
  { id: 'sinir', show: 'shannon', p: { band: 'telefon', snr: 30, m: 64 } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'seviye', show: 'nyquist', p },
  { id: 'sinir', show: 'shannon', p },
];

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
  // Sinyalin çizilen kısmı, 0 ile 1 arası.
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  if (step === 0) return { step, stage, prev: stage, fade: 1, q: 1 };
  return { step, stage, prev, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (1 - FADE)) };
}

// Grafiğin ekseni: x 0 ile 40 dB arası ve sağda gürültüsüz sütun; y bit/s/Hz, 0 ile 14 arası.
export const DB_MAX = 40;
export const EFF_MAX = 14;

export interface CapLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly labelX: number;
  // Seviyeler kutusu: x aralığı, üst ve alt.
  readonly signal: readonly [number, number, number, number];
  // Grafik: x aralığı, üst ve alt; gürültüsüz sütunun genişliği.
  readonly chart: readonly [number, number, number, number, number];
  // Bilgi satırlarının ilki ve satır aralığı.
  readonly info: readonly [number, number];
}
export const CAP_WIDE: CapLayout = {
  width: 600,
  height: 400,
  font: 13,
  labelX: 14,
  signal: [14, 290, 52, 256],
  chart: [318, 586, 52, 256, 40],
  info: [300, 24],
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const CAP_NARROW: CapLayout = {
  width: 400,
  height: 286,
  font: 12,
  labelX: 8,
  signal: [8, 190, 36, 170],
  chart: [226, 392, 36, 170, 28],
  info: [200, 17],
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/kapasite-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { band, snr, m } = stage.p;
  const b = BAND_HZ[band];
  const vars = { b: bandText(b), m, bits: Math.log2(m), sym: rateText(2 * b).replace('bit/s', 'baud'), ny: rateText(nyquist(b, m)), snr, ratio: snr === 'yok' ? 0 : numText(snrRatio(snr)), sh: rateText(shannon(b, snr)), max: snr === 'yok' ? 0 : Math.floor(maxLevels(snr)), r: rateText(reachable(b, m, snr)) };
  if (stage.show === 'nyquist') {
    const body = [part(m === 2 ? 'nyquist-bir' : 'nyquist', vars)];
    if (snr !== 'yok') body.push(part(separable(m, snr) ? 'ayrilir' : 'karisir', vars));
    return { title: part('b-nyquist'), body };
  }
  if (snr === 'yok') return { title: part('b-shannon'), body: [part('shannon-yok', vars)] };
  return { title: part('b-shannon'), body: [part('shannon', vars), part(nyquist(b, m) > shannon(b, snr) ? 'sinirli' : 'altinda', vars)] };
}

export interface CapLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): CapLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
