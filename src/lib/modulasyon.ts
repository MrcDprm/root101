import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Modülasyon: sayısal bitler bir taşıyıcı dalganın genliği, frekansı ya da fazı değiştirilerek gönderilir. Her yöntemin
// sembolleri iki boyutlu bir düzlemde birer noktadır, buna yıldız diyagramı denir: yatay eksen taşıyıcının kosinüs
// bileşeni I, dikey eksen sinüs bileşeni Q. Bir sembol birden çok bit taşıyabilir; noktalar sıklaştıkça hız artar ama
// gürültü alınan noktayı komşu noktaya daha kolay yaklaştırır. Bütün yöntemlerde sembol başına ortalama enerji 1'dir,
// böylece aynı gürültü hepsine aynı ölçüde biner. FSK'nın iki frekansı birbirine diktir; diyagramda iki eksen iki
// frekanstır.

export const SCHEMES = ['ask', 'fsk', 'bpsk', 'qpsk', 'qam16'] as const;
export type Scheme = (typeof SCHEMES)[number];
export const NOISES = ['yok', 'az', 'orta', 'cok'] as const;
export type Noise = (typeof NOISES)[number];
// Her eksende gürültünün standart sapması.
export const SIGMA: Record<Noise, number> = { yok: 0, az: 0.12, orta: 0.25, cok: 0.45 };
// Dersin mesajı: 8 bit, ekranda soldan sağa gider.
export const MESSAGE: readonly (0 | 1)[] = [1, 0, 1, 1, 0, 0, 1, 0];
// Saniyede gönderilen sembol sayısı; bit hızı bununla sembol başına bitin çarpımıdır.
export const BAUD = 1e6;
// Gürültü deneyinde gönderilen sembol sayısı.
export const TRIALS = 64;
// Taşıyıcının bir bit süresindeki dalga sayısı; FSK'da 0 için 1, 1 için 2 dalga.
export const CARRIER = 2;
export const FSK_CYCLES: readonly [number, number] = [1, 2];

export const bitsPerSymbol = (s: Scheme) => (s === 'qpsk' ? 2 : s === 'qam16' ? 4 : 1);
export const bitRate = (s: Scheme) => BAUD * bitsPerSymbol(s);

export interface Point {
  readonly i: number;
  readonly q: number;
}
// Gray kodu: komşu seviyeler yalnız bir bitte ayrılır; 00 en solda, 10 en sağda.
const GRAY4: Record<string, number> = { '00': -3, '01': -1, '11': 1, '10': 3 };
// Bit grubunun yıldız diyagramındaki noktası.
export function pointOf(s: Scheme, bits: readonly (0 | 1)[]): Point {
  const b = bits.join('');
  switch (s) {
    case 'ask':
      return b === '1' ? { i: Math.SQRT2, q: 0 } : { i: 0, q: 0 };
    case 'fsk':
      return b === '1' ? { i: 0, q: 1 } : { i: 1, q: 0 };
    case 'bpsk':
      return { i: b === '1' ? 1 : -1, q: 0 };
    case 'qpsk':
      return { i: (bits[0] ? 1 : -1) / Math.SQRT2, q: (bits[1] ? 1 : -1) / Math.SQRT2 };
    default:
      return { i: (GRAY4[b.slice(0, 2)] as number) / Math.sqrt(10), q: (GRAY4[b.slice(2, 4)] as number) / Math.sqrt(10) };
  }
}
// Bir sembolün genliği ve fazı, derece olarak 0 ile 360 arası.
export const polarOf = (s: Scheme, bits: readonly (0 | 1)[]) => {
  const p = pointOf(s, bits);
  const deg = ((((Math.atan2(p.q, p.i) * 180) / Math.PI) % 360) + 360) % 360;
  return { amp: Math.hypot(p.i, p.q), deg };
};
export const groupsOf = (n: number): (0 | 1)[][] => Array.from({ length: 2 ** n }, (_, v) => Array.from({ length: n }, (_, k) => ((v >> (n - 1 - k)) & 1) as 0 | 1));
// Yöntemin bütün sembolleri: bit grubu ve noktası.
export const constellation = (s: Scheme) => groupsOf(bitsPerSymbol(s)).map((bits) => ({ bits, p: pointOf(s, bits) }));
export const energy = (s: Scheme) => {
  const c = constellation(s);
  return c.reduce((e, x) => e + x.p.i ** 2 + x.p.q ** 2, 0) / c.length;
};
const dist = (a: Point, b: Point) => Math.hypot(a.i - b.i, a.q - b.q);
export function minDistance(s: Scheme): number {
  const c = constellation(s);
  let best = Infinity;
  for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) best = Math.min(best, dist((c[a] as { p: Point }).p, (c[b] as { p: Point }).p));
  return best;
}
// Alıcının kararı: alınan noktaya en yakın sembol.
export function decide(s: Scheme, r: Point): (0 | 1)[] {
  let best = constellation(s)[0] as { bits: (0 | 1)[]; p: Point };
  for (const x of constellation(s)) if (dist(x.p, r) < dist(best.p, r)) best = x;
  return best.bits;
}
// Mesajın sembolleri.
export const symbolsOf = (s: Scheme, bits: readonly (0 | 1)[] = MESSAGE) => {
  const k = bitsPerSymbol(s);
  return Array.from({ length: bits.length / k }, (_, n) => bits.slice(n * k, (n + 1) * k));
};

// Dalga: t bit cinsinden, 0 ile mesajın uzunluğu arası. Genlik ve faz sembolün noktasından gelir; FSK'da frekans.
// Sonuç yöntemin en büyük genliğine bölünür, çizim -1 ile 1 arasında kalır.
export function waveAt(s: Scheme, t: number, bits: readonly (0 | 1)[] = MESSAGE): number {
  const k = bitsPerSymbol(s);
  const n = Math.min(bits.length / k - 1, Math.max(0, Math.floor(t / k)));
  const sym = bits.slice(n * k, (n + 1) * k);
  if (s === 'fsk') return Math.sin(2 * Math.PI * (FSK_CYCLES[sym[0] as 0 | 1] as number) * t);
  const p = pointOf(s, sym);
  const amp = Math.hypot(p.i, p.q);
  const peak = Math.max(...constellation(s).map((x) => Math.hypot(x.p.i, x.p.q)));
  return (amp / peak) * Math.cos(2 * Math.PI * CARRIER * t + Math.atan2(p.q, p.i));
}
export const carrierAt = (t: number) => Math.cos(2 * Math.PI * CARRIER * t);

// Belirlenimli gürültü: her denemede aynı sayılar çıkar, testler ve ekran aynı sonucu görür.
function lcg(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return (x + 0.5) / 4294967296;
  };
}
const rnd = lcg(20261208);
// Deneme sembollerinin bitleri, 4 bitlik gruplar halinde; her yöntem ihtiyacı kadarını kullanır.
export const TRIAL_BITS: readonly (0 | 1)[] = Array.from({ length: TRIALS * 4 }, () => (rnd() < 0.5 ? 0 : 1));
// Birim gürültü: Box-Muller ile normal dağılımlı sayı çiftleri.
export const UNIT_NOISE: readonly Point[] = Array.from({ length: TRIALS }, () => {
  const u = rnd();
  const v = rnd();
  const r = Math.sqrt(-2 * Math.log(u));
  return { i: r * Math.cos(2 * Math.PI * v), q: r * Math.sin(2 * Math.PI * v) };
});

// Alınan dalgaya binen gürültü: dalga çiziminin her örneği için bir sayı. Deneme gürültüsünden sonra üretilir.
export const WAVE_SAMPLES = 320;
export const WAVE_NOISE: readonly number[] = Array.from({ length: WAVE_SAMPLES + 1 }, () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()));

export interface Trial {
  readonly bits: readonly (0 | 1)[];
  readonly sent: Point;
  readonly got: Point;
  readonly decided: readonly (0 | 1)[];
  readonly bitErrors: number;
}
export function trials(s: Scheme, noise: Noise): Trial[] {
  const k = bitsPerSymbol(s);
  const sigma = SIGMA[noise];
  return Array.from({ length: TRIALS }, (_, n) => {
    const bits = TRIAL_BITS.slice(n * 4, n * 4 + k);
    const sent = pointOf(s, bits);
    const e = UNIT_NOISE[n] as Point;
    const got = { i: sent.i + sigma * e.i, q: sent.q + sigma * e.q };
    const decided = decide(s, got);
    return { bits, sent, got, decided, bitErrors: decided.filter((b, j) => b !== bits[j]).length };
  });
}
export const symbolErrors = (t: readonly Trial[]) => t.filter((x) => x.bitErrors > 0).length;
export const bitErrors = (t: readonly Trial[]) => t.reduce((n, x) => n + x.bitErrors, 0);

// Ayırıcı noktadır, ekranda dile göre çevrilir.
export const numText = (x: number) => `${Number(x.toPrecision(3))}`;
export const rateText = (bps: number) => `${numText(bps / 1e6)} Mbit/s`;
export const bitsText = (bits: readonly (0 | 1)[]) => bits.join('');

export interface Params {
  readonly s: Scheme;
  readonly noise: Noise;
}
export type Show = 'bos' | 'dalga' | 'gurultu';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { s: 'ask', noise: 'yok' } },
  { id: 'ask', show: 'dalga', p: { s: 'ask', noise: 'yok' } },
  { id: 'fsk', show: 'dalga', p: { s: 'fsk', noise: 'yok' } },
  { id: 'psk', show: 'dalga', p: { s: 'bpsk', noise: 'yok' } },
  { id: 'qpsk', show: 'dalga', p: { s: 'qpsk', noise: 'yok' } },
  { id: 'qam', show: 'dalga', p: { s: 'qam16', noise: 'yok' } },
  { id: 'gurultu', show: 'gurultu', p: { s: 'qam16', noise: 'orta' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'dalga', show: 'dalga', p },
  { id: 'gurultu', show: 'gurultu', p },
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
  if (step === 0) return { step, stage, prev: stage, fade: 1, q: 1 };
  return { step, stage, prev, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (1 - FADE)) };
}

export interface ModLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly labelX: number;
  // Bit satırı ve dalga kutusu: x aralığı, üst ve alt.
  readonly bitsY: number;
  readonly wave: readonly [number, number, number, number];
  // Yıldız diyagramının merkezi ve yarıçapı; 1 birim ölçeği.
  readonly star: readonly [number, number, number];
  // Bilgi kutusunun sol üst köşesi ve satır aralığı.
  readonly info: readonly [number, number, number];
}
export const MOD_WIDE: ModLayout = {
  width: 600,
  height: 400,
  font: 13,
  labelX: 14,
  bitsY: 70,
  wave: [60, 586, 84, 200],
  star: [150, 302, 80],
  info: [292, 240, 26],
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const MOD_NARROW: ModLayout = {
  width: 400,
  height: 286,
  font: 12,
  labelX: 8,
  bitsY: 48,
  wave: [44, 392, 58, 136],
  star: [70, 214, 52],
  info: [150, 172, 20],
};
// Yıldız diyagramının ekseni ±1,6 birimdir; en dıştaki 16-QAM noktası 1,34'tedir.
export const STAR_RANGE = 1.6;
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/modulasyon-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { s, noise } = stage.p;
  const k = bitsPerSymbol(s);
  if (stage.show === 'dalga') {
    return {
      title: part(`b-${s}`),
      body: [part(s), part(k === 1 ? 'hiz-bir' : 'hiz', { k, n: MESSAGE.length / k, rate: rateText(bitRate(s)) })],
    };
  }
  const t = trials(s, noise);
  const se = symbolErrors(t);
  const vars = { d: numText(minDistance(s)), trials: TRIALS, se, bits: TRIALS * k, be: bitErrors(t) };
  return {
    title: part('b-gurultu'),
    body: [part(noise === 'yok' ? 'gurultu-yok' : `gurultu-${noise}`), part('mesafe', vars), part(se === 0 ? 'hatasiz' : 'hatali', vars)],
  };
}

export interface ModLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ModLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
