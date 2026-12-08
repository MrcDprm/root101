import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İletim ortamları: aynı veri iki bina arasında dört ortamla gider. Bükümlü çift, koaksiyel kablo ve fiber kılavuzlu
// ortamdır, sinyal kablonun yolunu izler; kablosuz ortam kılavuzsuzdur, radyo dalgası her yöne yayılır.
// Kayıplar ortamın çalıştığı frekansta tipik değerlerdir: Cat 6 bükümlü çift 100 MHz'te 100 m'de yaklaşık 20 dB,
// RG-6 koaks 100 MHz'te yaklaşık 6,5 dB, tek modlu fiber 1310 nm'de km'de yaklaşık 0,4 dB. Kablosuzda boş uzay kaybı
// fizikten gelir: 20 log d artı 20 log f artı 20 log 4π/c; 2,4 GHz'te 1 m'de yaklaşık 40 dB.
// Alıcının sınırı bu modelin kabulüdür: kablolu alıcılar 20 dB kaybı kaldırır, bu Cat 6'nın Ethernet'in bakır için
// koyduğu 100 m sınırında verdiği kayıptır. Wi-Fi vericisi Avrupa sınırı olan 20 dBm basar, 802.11 alıcısı 6 Mbit/s
// için -82 dBm'yi duymak zorundadır; pay 102 dB. Duvar ve engel hesaba katılmaz, kablosuz yol açık alandır.

export type Medium = 'utp' | 'koaks' | 'fiber' | 'kablosuz';
export const MEDIA: readonly Medium[] = ['utp', 'koaks', 'fiber', 'kablosuz'];
export const GUIDED: readonly Medium[] = ['utp', 'koaks', 'fiber'];

// Kablolu ortamların 100 m'deki kaybı, dB.
export const LOSS_PER_100M: Readonly<Record<Exclude<Medium, 'kablosuz'>, number>> = { utp: 20, koaks: 6.5, fiber: 0.04 };
export const WIFI_HZ = 2.4e9;
export const LIGHT_M_PER_S = 299_792_458;
export const GUIDED_BUDGET = 20;
export const WIFI_TX_DBM = 20;
export const WIFI_SENS_DBM = -82;
export const WIRELESS_BUDGET = WIFI_TX_DBM - WIFI_SENS_DBM;

// Boş uzay kaybı, dB; uzaklık metre. 1 m'nin altı 1 m sayılır, antenin hemen yanı.
export const fspl = (m: number) => 20 * Math.log10(Math.max(1, m)) + 20 * Math.log10(WIFI_HZ) + 20 * Math.log10((4 * Math.PI) / LIGHT_M_PER_S);
export const lossOf = (m: Medium, d: number) => (m === 'kablosuz' ? fspl(d) : (LOSS_PER_100M[m] * d) / 100);
export const budgetOf = (m: Medium) => (m === 'kablosuz' ? WIRELESS_BUDGET : GUIDED_BUDGET);
// Alıcının sinyali okuyabildiği en uzun yol, metre.
export const limitOf = (m: Medium) => (m === 'kablosuz' ? 10 ** ((WIRELESS_BUDGET - fspl(1)) / 20) : (GUIDED_BUDGET / LOSS_PER_100M[m]) * 100);
// Yolu sınırı aşmayan parçalara bölmek için gereken tekrarlayıcı sayısı. Kayan noktalı bölme tam katlarda 1,0000001
// verebilir; çok küçük fazlalık yok sayılır.
export const repeatersOf = (m: Medium, d: number) => Math.max(0, Math.ceil(d / limitOf(m) - 1e-9) - 1);

export const DISTANCES = [10, 100, 500, 1000, 10000] as const;
export type Distance = (typeof DISTANCES)[number];
export type Noise = 'yok' | 'motor' | 'firin' | 'ikisi';
export const NOISES: readonly Noise[] = ['yok', 'motor', 'firin', 'ikisi'];
export const motorOn = (n: Noise) => n === 'motor' || n === 'ikisi';
export const ovenOn = (n: Noise) => n === 'firin' || n === 'ikisi';
// Motorun gürültüsü bakıra biner ama bükümlü çiftte fark alınınca, koaksta ekranda silinir; ışık ve 2,4 GHz kanalı
// motordan etkilenmez. Mikrodalga fırın 2,45 GHz'te çalışır ve yalnız Wi-Fi'yi bozar.
export const reachedBy = (m: Medium, n: Noise) => ({ motor: motorOn(n) && (m === 'utp' || m === 'koaks'), oven: ovenOn(n) && m === 'kablosuz' });
export const disturbed = (m: Medium, n: Noise) => reachedBy(m, n).oven;

export interface Params {
  readonly d: Distance;
  readonly noise: Noise;
}
export const LESSON_PARAMS: Params = { d: 100, noise: 'yok' };

// Uzaklık yazısı: 1 km ve üstü km, altı m; ayırıcı noktadır, ekranda dile göre çevrilir.
export const distText = (m: number) => (m >= 1000 ? `${Number((m / 1000).toPrecision(3))} km` : `${Math.round(m)} m`);
// Kayıp yazısı, dB, üç anlamlı basamakla.
export const dbText = (db: number) => `${Number(db.toPrecision(3))} dB`;

export type Verdict = 'okunur' | 'tekrar';
export const verdictOf = (m: Medium, d: number): Verdict => (repeatersOf(m, d) === 0 ? 'okunur' : 'tekrar');

// Sinyalin yolun bir noktasındaki gücü, 0 ile 1 arası: 1 vericinin çıkışı, 0 alıcının sınırı. Tekrarlayıcı sinyali
// temiz olarak yeniden ürettiği için güç her tekrarlayıcıda başa döner.
export function strengthAt(m: Medium, d: number, frac: number): number {
  const x = Math.min(1, Math.max(0, frac)) * d;
  const n = repeatersOf(m, d);
  const seg = n === 0 ? d : limitOf(m);
  const local = n === 0 ? x : Math.max(0, x - Math.min(n, Math.floor(x / seg + 1e-9)) * seg);
  return Math.min(1, Math.max(0, 1 - lossOf(m, local) / budgetOf(m)));
}
// Tekrarlayıcıların yol üstündeki yeri, yolun kesri olarak.
export const repeaterSpots = (m: Medium, d: number) => Array.from({ length: repeatersOf(m, d) }, (_, i) => ((i + 1) * limitOf(m)) / d);

// Adımlar: kurulum ortamları tanıtır, her ortam kendi adımında sinyalini gönderir, zayıflama kayıpları grafikte
// karşılaştırır, parazit motorla fırının dört ortama etkisini gösterir.
export type Show = 'bos' | Medium | 'zayiflama' | 'parazit';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const L = LESSON_PARAMS;
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: L },
  ...MEDIA.map((m): Stage => ({ id: m, show: m, p: L })),
  { id: 'zayiflama', show: 'zayiflama', p: L },
  { id: 'parazit', show: 'parazit', p: { d: L.d, noise: 'ikisi' } },
];
export const experimentStages = (p: Params): Stage[] => [
  ...MEDIA.map((m): Stage => ({ id: m, show: m, p })),
  { id: 'zayiflama', show: 'zayiflama', p },
  { id: 'parazit', show: 'parazit', p },
];
export const isMedium = (s: string): s is Medium => (MEDIA as readonly string[]).includes(s);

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
  // Sinyalin yolun ne kadarını aldığı, 0 ile 1 arası.
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  if (step === 0) return { step, stage, prev: stage, fade: 1, q: stage.show === 'bos' ? 0 : 1 };
  return { step, stage, prev, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (1 - FADE)) };
}

// Zayıflama grafiği: x uzaklığın 10 tabanında logaritması, 1 m ile 10 km arası; y kayıp, 0 ile 120 dB arası.
export const CHART_MAX_DB = 120;
export const CHART_DECADES = 4;
export const curveOf = (m: Medium, n = 80): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const x = (i / n) * CHART_DECADES;
    return [x, lossOf(m, 10 ** x)];
  });

export interface OrtamLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kesit resminin merkezi ve yarıçapı, kablonun iki ucu, ölçerin solu ve genişliği.
  readonly iconX: number;
  readonly iconR: number;
  readonly cable: readonly [number, number];
  readonly meter: readonly [number, number];
  readonly lanes: Readonly<Record<Medium, number>>;
  // Motor ve fırın: merkez ve boy.
  readonly motor: readonly [number, number];
  readonly oven: readonly [number, number];
  readonly source: number;
  readonly chart: readonly [number, number, number, number];
}
export const ORTAM_WIDE: OrtamLayout = {
  width: 600,
  height: 400,
  font: 13,
  iconX: 46,
  iconR: 20,
  cable: [86, 432],
  meter: [452, 136],
  lanes: { utp: 82, koaks: 168, fiber: 254, kablosuz: 340 },
  motor: [300, 125],
  oven: [300, 297],
  source: 34,
  chart: [70, 48, 496, 268],
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const ORTAM_NARROW: OrtamLayout = {
  width: 400,
  height: 280,
  font: 12,
  iconX: 26,
  iconR: 14,
  cable: [50, 266],
  meter: [278, 116],
  lanes: { utp: 64, koaks: 124, fiber: 184, kablosuz: 244 },
  motor: [222, 94],
  oven: [222, 214],
  source: 24,
  chart: [44, 40, 340, 168],
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Grafiğin altındaki göstergede her ortamın renk kutusu ve kısa adı yan yana durur; öğelerin başladığı x.
export const legendGap = (v: OrtamLayout) => (v.width < 500 ? 12 : 18);
export const legendStarts = (v: OrtamLayout, names: readonly string[]) =>
  names.map((_, i) => v.chart[0] + names.slice(0, i).reduce((s, n) => s + 14 + textWidth(n, v.font - 1) + legendGap(v), 0));

// Deneyin adım metinleri; anahtarlar src/i18n/ortam-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function verdictPart(m: Medium, d: number): TextPart {
  const n = repeatersOf(m, d);
  const wireless = m === 'kablosuz' ? 'kablosuz-' : '';
  const vars = { budget: budgetOf(m), limit: distText(limitOf(m)), n };
  if (n === 0) return part(`${wireless}icinde`, vars);
  // Kablosuzda ara verici yalnız 10 km'de gerekir, 7 tane; tekil metne ihtiyaç yoktur.
  return part(`${wireless}${n === 1 && !wireless ? 'tekrar-tek' : 'tekrar'}`, vars);
}
function stageText(stage: Stage): LabText {
  const { d, noise } = stage.p;
  const dist = distText(d);
  const loss = (m: Medium) => dbText(lossOf(m, d));
  switch (stage.show) {
    case 'utp':
    case 'koaks':
    case 'fiber':
    case 'kablosuz': {
      const m = stage.show;
      const body = [part(m, { dist, loss: loss(m) }), verdictPart(m, d)];
      if (reachedBy(m, noise).motor) body.push(part(`${m}-motor`));
      if (reachedBy(m, noise).oven) body.push(part('kablosuz-firin'));
      return { title: part(`b-${m}`), body };
    }
    case 'zayiflama':
      return { title: part('b-zayiflama'), body: [part('zayiflama'), part('zayiflama-sayilar', { dist, utp: loss('utp'), koaks: loss('koaks'), fiber: loss('fiber'), kablosuz: loss('kablosuz') })] };
    default: {
      if (noise === 'yok') return { title: part('b-parazit'), body: [part('parazit-yok')] };
      const body: TextPart[] = [];
      if (motorOn(noise)) body.push(part('parazit-motor'));
      if (ovenOn(noise)) body.push(part('parazit-firin'));
      body.push(part(ovenOn(noise) ? 'parazit-sonuc-firin' : 'parazit-sonuc'));
      return { title: part('b-parazit'), body };
    }
  }
}

export interface OrtamLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): OrtamLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
