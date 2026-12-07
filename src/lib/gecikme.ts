import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Gecikme türleri: bir paket Y1'den hat üzerinden Y2'ye gider. Y1'de geçen süre üç gecikmedir, işleme, kuyruk ve
// iletim; hatta geçen süre yayılmadır. Gecikme türleri ve sayılar Kurose ve Ross'un 1.4 bölümünden.
// İletim: paketin bitlerini hatta basmak, L bölü R. Yayılma: bir bitin hattın bir ucundan öbürüne gitmesi, d bölü s.
// Kuyruk: önündeki paketlerin iletilmesini beklemek. 1.4 bölümü kuyruğu yalnız I ile niteler; ortalama I çarpı L/R bölü
// 1 eksi I formülü aynı kitabın 1. bölüm problemlerinde verilen kabuldür. Bu formül paketlerin rastgele geldiğini ve
// boylarının da rastgele olduğunu varsayar; sahnede paketler aynı boyda çizilse de hesap bu kabulle yapılır. I trafik
// yoğunluğudur, gelen bit hızı bölü hattın hızı.

export const PACKET_BITS = 12000;
// Bitlerin hattaki hızı, km/ms: saniyede 200000 km.
export const SIGNAL_KM_PER_MS = 200;
export const PROC_MS = 0.02;
export const RATES = [10, 100, 1000] as const;
export type Rate = (typeof RATES)[number];
export const DISTANCES = [1, 100, 1000, 10000] as const;
export type Distance = (typeof DISTANCES)[number];
// Trafik yoğunluğu, yüzde. Bu değerlerde ortalama olarak önde bulunan paket sayısı tam sayıdır: 1, 3 ve 9.
export const LOADS = [50, 75, 90] as const;
export type Load = (typeof LOADS)[number];

export interface Params {
  readonly rate: Rate;
  readonly km: Distance;
  readonly load: Load;
}
export const LESSON_PARAMS: Params = { rate: 10, km: 1000, load: 75 };

export type Delay = 'isleme' | 'kuyruk' | 'iletim' | 'yayilma';
export const DELAYS: readonly Delay[] = ['isleme', 'kuyruk', 'iletim', 'yayilma'];

// Gecikmeler, ms.
export const transOf = (rate: number) => PACKET_BITS / (rate * 1000);
export const propOf = (km: number) => km / SIGNAL_KM_PER_MS;
export const aheadOf = (load: number) => Math.round(load / (100 - load));
export const meanQueue = (load: number, rate: number) => (load / (100 - load)) * transOf(rate);
export function delaysOf(p: Params): Readonly<Record<Delay, number>> {
  return { isleme: PROC_MS, kuyruk: aheadOf(p.load) * transOf(p.rate), iletim: transOf(p.rate), yayilma: propOf(p.km) };
}
export const totalOf = (p: Params) => DELAYS.reduce((s, d) => s + delaysOf(p)[d], 0);
// Gecikmelerin başladığı an: her biri öncekinin bittiği yerden başlar.
export function startOf(p: Params, d: Delay): number {
  const ds = delaysOf(p);
  let s = 0;
  for (const x of DELAYS) {
    if (x === d) return s;
    s += ds[x];
  }
  return s;
}
// Paketin hatta kapladığı boy, km: iletim sürerken ilk bit bu kadar yol alır.
export const lengthOnWire = (rate: number) => SIGNAL_KM_PER_MS * transOf(rate);

// Bir paketin hattaki ön ve arka ucu, hattın kesri olarak. t iletimin başlamasından beri geçen süredir.
export function wireAt(p: Params, t: number): { readonly front: number; readonly rear: number } {
  // Kayan noktalı bölme varış anında 0,99999 gibi bir değer verebilir; uçlara çok yakın değer uca yuvarlanır ki
  // varmış paket hattın sonunda ince bir parça bırakmasın.
  const clamp = (x: number) => (x >= 1 - 1e-9 ? 1 : x <= 1e-9 ? 0 : x);
  return { front: clamp((SIGNAL_KM_PER_MS * t) / p.km), rear: clamp((SIGNAL_KM_PER_MS * (t - transOf(p.rate))) / p.km) };
}
// Kuyruktaki paketler: önümüzdekiler 0'dan n eksi 1'e, bizimki n. Paket k, işleme bittikten k çarpı iletim süresi sonra
// iletilmeye başlar.
export const sendStart = (p: Params, k: number) => PROC_MS + k * transOf(p.rate);
export const arrivedBy = (p: Params, k: number) => sendStart(p, k) + transOf(p.rate) + propOf(p.km);

// Adımlar: bos yolu gösterir, dört gecikme kendi adımında kendi ölçeğiyle oynar, toplam dört payı, yogunluk ortalama
// kuyruk gecikmesinin trafik yoğunluğuna göre eğrisini çizer.
export type Show = 'bos' | Delay | 'toplam' | 'yogunluk';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const L = LESSON_PARAMS;
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: L },
  ...DELAYS.map((d): Stage => ({ id: d, show: d, p: L })),
  { id: 'toplam', show: 'toplam', p: L },
  { id: 'yogunluk', show: 'yogunluk', p: L },
];
export const experimentStages = (p: Params): Stage[] => [...DELAYS.map((d): Stage => ({ id: d, show: d, p })), { id: 'toplam', show: 'toplam', p }, { id: 'yogunluk', show: 'yogunluk', p }];

export const STEP_MS = 3600;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const isDelay = (s: Show): s is Delay => (DELAYS as readonly string[]).includes(s);
// Adımın oynadığı aralık, ms: gecikme adımı kendi gecikmesini oynar; öteki adımlar paket gelmeden önceyi ya da
// vardıktan sonrayı gösterir.
export function spanOf(s: Stage): readonly [number, number] {
  if (isDelay(s.show)) {
    const a = startOf(s.p, s.show);
    return [a, a + delaysOf(s.p)[s.show]];
  }
  const end = totalOf(s.p);
  return s.show === 'bos' ? [-1, -1] : [end, end];
}

export const FADE = 0.15;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  readonly fade: number;
  // Paketin Y1'e girdiği andan beri geçen süre, ms; -1 paket henüz gelmedi demektir.
  readonly t: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const q = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  const [a, b] = spanOf(stage);
  const t = a + clamp01((q - FADE) / (1 - FADE)) * (b - a);
  if (step === 0) return { step, stage, prev: stage, fade: 1, t: b };
  return { step, stage, prev, fade: clamp01(q / FADE), t };
}

// Süre yazısı, ms, üç anlamlı basamakla; ayırıcı noktadır, ekranda dile göre çevrilir.
export const msText = (ms: number) => `${Number(ms.toPrecision(3))} ms`;

// Yoğunluk grafiği: x yoğunluk 0 ile 0,95 arası, y ortalama kuyruk gecikmesi, iletim süresinin katı olarak.
export const CURVE_MAX = 0.95;
export const curvePoints = (n = 60): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const r = (i / n) * CURVE_MAX;
    return [r, r / (1 - r)];
  });

export interface GecikmeLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly y: number;
  // Y1'in, kuyruğun başının ve sonunun, hattın iki ucunun ve Y2'nin x konumu.
  readonly y1: number;
  readonly queue: readonly [number, number];
  readonly link: readonly [number, number];
  readonly y2: number;
  readonly node: number;
  readonly bars: readonly [number, number, number, number];
  readonly chart: readonly [number, number, number, number];
}
export const QUEUE_SLOTS = 10;
export const GECIKME_WIDE: GecikmeLayout = { width: 600, height: 400, font: 13, y: 140, y1: 62, queue: [96, 246], link: [258, 540], y2: 566, node: 26, bars: [16, 296, 568, 96], chart: [70, 40, 500, 210] };
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const GECIKME_NARROW: GecikmeLayout = { width: 400, height: 288, font: 12, y: 102, y1: 44, queue: [66, 172], link: [180, 354], y2: 376, node: 20, bars: [8, 200, 384, 84], chart: [52, 30, 330, 132] };
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Toplam çubuğunun altındaki gösterge iki sütundur; her gecikmenin adı ve süresi yan yana yazılır.
export const LEGEND_COLUMNS = 2;
export const legendColumn = (v: GecikmeLayout) => (v.bars[2] - 24) / LEGEND_COLUMNS;

// Deneyin adım metinleri; anahtarlar src/i18n/gecikme-deney.ts'tedir. @ ile başlayan değer gecikmenin adına çevrilir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const ds = delaysOf(p);
  const vars = {
    proc: msText(ds.isleme),
    queue: msText(ds.kuyruk),
    trans: msText(ds.iletim),
    prop: msText(ds.yayilma),
    total: msText(totalOf(p)),
    rate: p.rate >= 1000 ? `${p.rate / 1000} Gbit/s` : `${p.rate} Mbit/s`,
    km: p.km,
    n: aheadOf(p.load),
    load: p.load,
    len: Math.round(lengthOnWire(p.rate) * 100) / 100,
    mean: msText(meanQueue(p.load, p.rate)),
  };
  switch (stage.show) {
    case 'isleme':
      return { title: part('b-isleme'), body: [part('isleme', vars)] };
    case 'kuyruk':
      return { title: part('b-kuyruk'), body: [part(aheadOf(p.load) === 1 ? 'kuyruk-tek' : 'kuyruk', vars)] };
    case 'iletim':
      return { title: part('b-iletim'), body: [part('iletim', vars), part(lengthOnWire(p.rate) < p.km ? 'iletim-boy' : 'iletim-uzun', vars)] };
    case 'yayilma':
      return { title: part('b-yayilma'), body: [part('yayilma', vars)] };
    case 'toplam': {
      const top = DELAYS.reduce((a, b) => (ds[b] > ds[a] ? b : a));
      return { title: part('b-toplam'), body: [part('toplam', { ...vars, top: `@${top}` })] };
    }
    default:
      return { title: part('b-yogunluk'), body: [part('yogunluk', vars)] };
  }
}

export interface GecikmeLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): GecikmeLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
