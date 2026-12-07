import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İstemci sunucu ve eşler arası: bir sunucu aynı dosyayı N kişiye dağıtır. Süreler Kurose ve Ross'un akış modelinden gelir.
// İstemci sunucuda sunucu her istemciye ayrı bir kopya yükler; yükleme hızı N istemci arasında paylaşılır:
//   D = en büyüğü N çarpı F bölü us ile F bölü d.
// Eşler arasında her bit sunucudan en az bir kez çıkar, her eş dosyanın tamamını indirir ve toplam yükleme hızı sunucunun
// ve bütün eşlerin yükleme hızının toplamıdır:
//   D = en büyüğü F bölü us, F bölü d ve N çarpı F bölü us artı N çarpı u.
// Bu sınırlara ulaşılabilir; sahnede her eş dosyayı aynı hızla, F bölü D hızıyla alır.

export type Mode = 'cs' | 'p2p';
export const MODES: readonly Mode[] = ['cs', 'p2p'];
// Dosya 750 MB, yani 6000 Mbit. Sunucunun yükleme hızı ve her kişinin indirme hızı 60 Mbit/s.
export const FILE_MBIT = 6000;
export const SERVER_UP = 60;
export const DOWN = 60;
export const COUNTS = [2, 5, 10, 20] as const;
export type Count = (typeof COUNTS)[number];
export const PEER_UPS = [6, 12, 24] as const;
export type PeerUp = (typeof PEER_UPS)[number];

export interface Params {
  readonly n: number;
  readonly u: PeerUp;
}
export const LESSON_PARAMS: Params = { n: 10, u: 12 };

// Her alıcının dosyayı aldığı hız, Mbit/s.
export function rateOf(mode: Mode, p: Params): number {
  if (mode === 'cs') return Math.min(DOWN, SERVER_UP / p.n);
  return Math.min(SERVER_UP, DOWN, (SERVER_UP + p.n * p.u) / p.n);
}
// Dağıtım süresi, saniye: son alıcının dosyanın tamamını aldığı an.
export const timeOf = (mode: Mode, p: Params) => FILE_MBIT / rateOf(mode, p);

// Sürenin hangi sınırdan geldiği; adım metni darboğazı söyler.
export type Limit = 'sunucu' | 'indirme' | 'toplam';
export function limitOf(mode: Mode, p: Params): Limit {
  const r = rateOf(mode, p);
  if (r === DOWN) return 'indirme';
  if (mode === 'cs' || r === SERVER_UP) return 'sunucu';
  return 'toplam';
}
// N büyüdükçe eşler arasının süresi F bölü u'ya yaklaşır; daha fazla eş daha fazla yükleme getirir.
export const p2pLimit = (u: number) => FILE_MBIT / u;

// Eşler arasında bir eşin aldığı hızın ne kadarı sunucudan, ne kadarı öteki eşlerden gelir. Sunucu yükleme hızını eşler
// arasında eşit böler; kalanı eşler birbirine yükler.
export function sharesOf(p: Params): { fromServer: number; fromPeers: number } {
  const r = rateOf('p2p', p);
  const fromServer = Math.min(r, SERVER_UP / p.n);
  return { fromServer, fromPeers: r - fromServer };
}

// Adımlar: bos yalnız sunucuyu ve alıcıları gösterir, run dağıtımı oynatır, grafik süreleri N'ye göre çizer.
export type Show = 'bos' | 'run' | 'grafik' | 'ozet';
export interface Stage {
  readonly id: string;
  readonly mode: Mode;
  readonly p: Params;
  readonly show: Show;
}
const L = LESSON_PARAMS;
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', mode: 'cs', p: { ...L, n: 1 }, show: 'bos' },
  { id: 'tek', mode: 'cs', p: { ...L, n: 1 }, show: 'run' },
  { id: 'cs', mode: 'cs', p: L, show: 'run' },
  { id: 'p2p', mode: 'p2p', p: L, show: 'run' },
  { id: 'grafik', mode: 'p2p', p: L, show: 'grafik' },
  { id: 'ozet', mode: 'p2p', p: L, show: 'ozet' },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'cs', mode: 'cs', p, show: 'run' },
  { id: 'p2p', mode: 'p2p', p, show: 'run' },
  { id: 'grafik', mode: 'p2p', p, show: 'grafik' },
];

// Bütün adımlarda zaman aynı ölçekle akar: en uzun dağıtım adımın sonunda biter. Böylece kısa süren dağıtım adımın
// ortasında biter ve iki yol yan yana karşılaştırılabilir.
export const horizonOf = (stages: readonly Stage[]) => Math.max(...stages.filter((s) => s.show === 'run').map((s) => timeOf(s.mode, s.p)));

export const STEP_MS = 3200;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// Adımın ilk FADE kısmında görünüm değişir; kalan kısımda saat 0'dan ufka kadar akar.
export const FADE = 0.2;
export interface DagitimFrame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  readonly fade: number;
  // Benzetimin saati, saniye.
  readonly t: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): DagitimFrame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const p = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  const horizon = horizonOf(stages);
  // Dağıtım adımı bitince saat ufukta kalır; sonraki adımlar sonucu gösterir.
  const run = stage.show === 'run';
  const t = run ? clamp01((p - FADE) / (1 - FADE)) * horizon : horizon;
  if (step === 0) return { step, stage, prev: stage, fade: 1, t: run ? horizon : 0 };
  return { step, stage, prev, fade: clamp01(p / FADE), t };
}
// Bir alıcının t anında aldığı pay, 0 ile 1 arası.
export const progressAt = (mode: Mode, p: Params, t: number) => clamp01(t / timeOf(mode, p));

// Süre yazısı: saniye tam sayıya yuvarlanır; dakika ondalıklı tek basamakla, birimi metindedir.
export const secondsText = (s: number) => `${Math.round(s)} s`;
export const minutesText = (s: number) => `${Math.round((s / 60) * 10) / 10}`;

// Grafiğin ekseni: N 0 ile 30 arası; süre 0 ile istemci sunucunun 30'daki süresi arası.
export const CHART_N = 30;
export function chartPoints(mode: Mode, u: PeerUp): [number, number][] {
  return Array.from({ length: CHART_N }, (_, i) => {
    const n = i + 1;
    return [n, timeOf(mode, { n, u })];
  });
}
export const chartMax = () => timeOf('cs', { n: CHART_N, u: 6 });
export function chartTicks(max: number): number[] {
  const step = max / 3 >= 1000 ? 1000 : 500;
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
}

// Alıcıların yeri: sunucunun sağında satır satır; satırda en çok 5 alıcı.
export interface DagitimLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly server: readonly [number, number];
  // Alıcıların yerleştiği kutu: x, y, genişlik, yükseklik.
  readonly peers: readonly [number, number, number, number];
  // Süre çubuklarının kutusu.
  readonly bars: readonly [number, number, number, number];
  // Grafiğin kutusu.
  readonly chart: readonly [number, number, number, number];
}
export const DAGITIM_WIDE: DagitimLayout = { width: 600, height: 400, font: 13, server: [74, 150], peers: [200, 50, 390, 210], bars: [16, 300, 568, 92], chart: [70, 34, 500, 226] };
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const DAGITIM_NARROW: DagitimLayout = { width: 400, height: 288, font: 12, server: [56, 92], peers: [114, 12, 280, 168], bars: [8, 208, 384, 76], chart: [50, 24, 334, 146] };
export const PER_ROW = 5;
export function peerPos(v: DagitimLayout, n: number, i: number): readonly [number, number] {
  const [x, y, w, h] = v.peers;
  const rows = Math.ceil(n / PER_ROW);
  const row = Math.floor(i / PER_ROW);
  const inRow = Math.min(PER_ROW, n - row * PER_ROW);
  const col = i - row * PER_ROW;
  const cw = w / PER_ROW;
  const rh = h / Math.max(rows, 2);
  const top = y + (h - rows * rh) / 2;
  return [x + w / 2 + (col - (inRow - 1) / 2) * cw, top + rh * (row + 0.5)];
}
// Eşlerin bağlantı sırası: satırlar sırayla soldan sağa ve sağdan sola okunur; böylece ardışık iki eş hep yan yana ya da
// alt alta durur.
export function snakeOrder(n: number): number[] {
  const order: number[] = [];
  for (let row = 0; row * PER_ROW < n; row++) {
    const ids = Array.from({ length: Math.min(PER_ROW, n - row * PER_ROW) }, (_, c) => row * PER_ROW + c);
    order.push(...(row % 2 === 0 ? ids : ids.reverse()));
  }
  return order;
}
// Alıcının çizim ölçeği: geniş sahnede biraz büyük; ikiden çok satır varsa sığsın diye küçülür. Ölçek 1'de dizüstü 34
// birim geniş, 27 birim yüksektir.
export const peerScale = (v: DagitimLayout, n: number) => (v.width > 500 ? 1.4 : 1.2) * (n > PER_ROW * 2 ? 0.8 : 1);
export const PEER_BOX = { w: 34, top: 12, bottom: 15 } as const;
// Süre çubuklarının solundaki yol adının genişliği ve çubuğun sağında süre yazısına kalan yer.
export const barLabelWidth = (v: DagitimLayout) => (v.width > 500 ? 132 : 120);
export const BAR_TAIL = 70;
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/dagitim-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const vars = { n: p.n, u: p.u, us: SERVER_UP, rate: Math.round(rateOf(stage.mode, p) * 10) / 10, time: secondsText(timeOf(stage.mode, p)), min: minutesText(timeOf(stage.mode, p)) };
  if (stage.show === 'grafik') {
    const cs = timeOf('cs', p);
    const pp = timeOf('p2p', p);
    return {
      title: part('b-grafik'),
      body: [part('grafik', { ...vars, cs: secondsText(cs), p2p: secondsText(pp), ratio: Math.round((cs / pp) * 10) / 10, limit: secondsText(p2pLimit(p.u)) })],
    };
  }
  return { title: part(`b-${stage.mode}`, vars), body: [part(stage.mode, vars), part(`sinir-${stage.mode}-${limitOf(stage.mode, p)}`, vars)] };
}

export interface DagitimLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): DagitimLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
