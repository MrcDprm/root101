import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Paket ve devre anahtarlama: A, iki yönlendirici üzerinden B'ye 1 Mbit'lik bir mesaj gönderir. Yolda üç hat var, her
// biri 1 Mbit/s. Sayılar Kurose ve Ross'un 1.3 bölümündeki örneklere göre seçildi.
// Devre anahtarlamada her hat 10 kanala bölünür; önce kurulumla her hatta bir kanal ayrılır, sonra veri o kanaldan
// 100 kbit/s ile akar. Hatta başka konuşma olmasa da devre yalnız kendi kanalını kullanır.
// Paket anahtarlamada mesaj P pakete bölünür. Her yönlendirici paketin tamamını alınca iletir; paket i, hat j'de
// i artı j ile i artı j artı 1 çarpı T aralığında iletilir. T bir paketin bir hattan geçme süresidir. Toplam süre
// hat sayısı artı P eksi 1 çarpı T olur.

export type Mode = 'devre' | 'paket';
export const MODES: readonly Mode[] = ['devre', 'paket'];
// Düğümler soldan sağa: gönderen, iki yönlendirici, alıcı.
export const NODES = ['A', 'Y1', 'Y2', 'B'] as const;
export const LINKS = NODES.length - 1;
export const LINK_MBIT = 1;
export const CHANNELS = 10;
export const CHANNEL_MBIT = LINK_MBIT / CHANNELS;
export const MESSAGE_MBIT = 1;
export const SETUP_S = 0.5;
export const PACKETS = [1, 2, 4, 8] as const;
export type Packets = (typeof PACKETS)[number];
export const USERS = [10, 20, 35, 50] as const;
export type Users = (typeof USERS)[number];
// Bir kullanıcının zamanın yüzde kaçında konuştuğu ya da veri gönderdiği.
export const ACTIVITY = [10, 20, 30] as const;
export type Activity = (typeof ACTIVITY)[number];

export interface Params {
  readonly packets: Packets;
  readonly users: Users;
  readonly active: Activity;
}
export const LESSON_PARAMS: Params = { packets: 4, users: 35, active: 10 };

// İki yolun süresi, saniye. Yayılma gecikmesi ve paket başlıkları yok sayılır; ikisi Gecikme türleri konusundadır.
export const circuitTime = () => SETUP_S + MESSAGE_MBIT / CHANNEL_MBIT;
export const packetSlot = (packets: number) => MESSAGE_MBIT / packets / LINK_MBIT;
export const packetTime = (packets: number) => (LINKS + packets - 1) * packetSlot(packets);
export const timeOf = (mode: Mode, p: Params) => (mode === 'devre' ? circuitTime() : packetTime(p.packets));

// Paket i'nin hat j'den geçtiği aralık, saniye.
export const packetSpan = (packets: number, i: number, j: number): readonly [number, number] => {
  const T = packetSlot(packets);
  return [(i + j) * T, (i + j + 1) * T];
};
// Paket i, t anında nerede: hat j'de q kadar yol almış, ya da henüz çıkmamış veya varmış.
export type PacketAt = { readonly where: 'bekliyor' } | { readonly where: 'hat'; readonly link: number; readonly q: number } | { readonly where: 'vardi' };
export function packetAt(packets: number, i: number, t: number): PacketAt {
  const T = packetSlot(packets);
  const k = t / T - i;
  if (k < 0) return { where: 'bekliyor' };
  if (k >= LINKS) return { where: 'vardi' };
  const link = Math.floor(k);
  return { where: 'hat', link, q: k - link };
}

// Kurulumda sinyal önce A'dan B'ye gider, her hattan geçerken o hatta bir kanal ayırır; sonra onay B'den A'ya döner.
// Gidiş kurulumun ilk GO kısmını sürer.
const GO = 0.6;
export function setupAt(t: number): { readonly forward: boolean; readonly x: number; readonly reserved: number } {
  const s = Math.min(1, Math.max(0, t / SETUP_S));
  if (s < GO) {
    const x = (s / GO) * LINKS;
    return { forward: true, x, reserved: Math.min(LINKS, Math.floor(x) + 1) };
  }
  return { forward: false, x: LINKS * (1 - (s - GO) / (1 - GO)), reserved: LINKS };
}

// Hatlardaki kanalların durumu. Bizim konuşmamızın kanalı her hatta başka olabilir; ötekiler başka konuşmalarındır,
// bir kısmı o an konuşuyor, bir kısmı susuyor ama kanalı yine ayrılmış.
export const OUR_LANE: readonly number[] = [2, 6, 4];
export type Lane = 'bos' | 'konusuyor' | 'susuyor';
export const OTHER_LANES: readonly (readonly Lane[])[] = [
  ['konusuyor', 'bos', 'bos', 'susuyor', 'konusuyor', 'bos', 'konusuyor', 'bos', 'susuyor', 'bos'],
  ['bos', 'konusuyor', 'susuyor', 'bos', 'bos', 'konusuyor', 'bos', 'konusuyor', 'bos', 'susuyor'],
  ['susuyor', 'bos', 'konusuyor', 'konusuyor', 'bos', 'bos', 'bos', 'susuyor', 'konusuyor', 'bos'],
];

// İstatistiksel çoğullama: N kullanıcının her biri zamanın a kadarında etkin, etkin olan 100 kbit/s ister. Devre
// anahtarlama en çok kanal sayısı kadar kullanıcı kabul eder. Paket anahtarlama herkesi kabul eder; aynı anda kanal
// sayısından fazla kullanıcı etkin olursa hat yetmez ve paketler kuyrukta bekler.
export function binomial(n: number, a: number): number[] {
  const out: number[] = [];
  let c = 1;
  for (let k = 0; k <= n; k++) {
    out.push(c * a ** k * (1 - a) ** (n - k));
    c = (c * (n - k)) / (k + 1);
  }
  return out;
}
export const overflowOf = (users: number, active: number) =>
  binomial(users, active / 100)
    .slice(CHANNELS + 1)
    .reduce((s, x) => s + x, 0);
// Olasılık yazısı: yüzde, iki anlamlı basamakla. Milyonda birden küçükse ayrı bir anahtar kullanılır.
export const TINY = 1e-6;
export const percentText = (p: number) => String(Number((p * 100).toPrecision(2)));

// Adımlar: bos yolu gösterir, kur devrenin kurulumunu, run gönderimi, dagilim etkin kullanıcıların dağılımını.
export type Show = 'bos' | 'kur' | 'run' | 'dagilim' | 'ozet';
export interface Stage {
  readonly id: string;
  readonly mode: Mode;
  readonly p: Params;
  readonly show: Show;
  // Gönderimin saati bu andan başlar; derste kurulum ayrı adımda gösterildiği için devre adımı kurulumun sonundan başlar.
  readonly from: number;
}
const L = LESSON_PARAMS;
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', mode: 'devre', p: L, show: 'bos', from: 0 },
  { id: 'kur', mode: 'devre', p: L, show: 'kur', from: 0 },
  { id: 'devre', mode: 'devre', p: L, show: 'run', from: SETUP_S },
  { id: 'paket', mode: 'paket', p: L, show: 'run', from: 0 },
  { id: 'dagilim', mode: 'paket', p: L, show: 'dagilim', from: 0 },
  { id: 'ozet', mode: 'paket', p: L, show: 'ozet', from: 0 },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'devre', mode: 'devre', p, show: 'run', from: 0 },
  { id: 'paket', mode: 'paket', p, show: 'run', from: 0 },
  { id: 'dagilim', mode: 'paket', p, show: 'dagilim', from: 0 },
];

export const STEP_MS = 3600;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// Adımın ilk FADE kısmında görünüm değişir; kalan kısımda saat from'dan adımın kendi süresine kadar akar. Her adım kendi
// ölçeğiyle oynar ki kısa süren paket gönderimi de görülebilsin; alttaki çubuklar iki süreyi aynı ölçekte karşılaştırır.
export const FADE = 0.15;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  readonly fade: number;
  // Benzetimin saati, saniye.
  readonly t: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const endOf = (s: Stage) => (s.show === 'kur' ? SETUP_S : timeOf(s.mode, s.p));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const p = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  const animated = stage.show === 'run' || stage.show === 'kur';
  const end = endOf(stage);
  const t = !animated ? (stage.show === 'bos' ? 0 : end) : stage.from + clamp01((p - FADE) / (1 - FADE)) * (end - stage.from);
  if (step === 0) return { step, stage, prev: stage, fade: 1, t: animated ? end : t };
  return { step, stage, prev, fade: clamp01(p / FADE), t };
}

// Süre yazısı: saniye, en çok iki ondalık basamakla; ayırıcı noktadır, ekranda dile göre çevrilir.
export const secondsText = (s: number) => `${Math.round(s * 100) / 100} s`;

// Alıcının t anında aldığı pay. Devrede veri kurulumdan sonra sabit hızla akar; pakette her varan paket bir pay ekler.
export function receivedAt(mode: Mode, p: Params, t: number): number {
  if (mode === 'devre') return clamp01((t - SETUP_S) / (circuitTime() - SETUP_S));
  let n = 0;
  for (let i = 0; i < p.packets; i++) if (packetAt(p.packets, i, t).where === 'vardi') n++;
  return n / p.packets;
}

export interface AnahtarlamaLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Düğümlerin x konumu ve yolun yüksekliği.
  readonly xs: readonly [number, number, number, number];
  readonly y: number;
  // Düğümün yarı genişliği; hatlar düğümün kenarından başlar.
  readonly node: number;
  // Kanallar arası uzaklık; on kanal bu aralıkla üst üste çizilir.
  readonly lane: number;
  // Mesaj kutularının satırı.
  readonly boxY: number;
  readonly bars: readonly [number, number, number, number];
  readonly chart: readonly [number, number, number, number];
}
export const ANAHTARLAMA_WIDE: AnahtarlamaLayout = { width: 600, height: 400, font: 13, xs: [64, 222, 378, 536], y: 124, node: 28, lane: 7, boxY: 238, bars: [16, 300, 568, 92], chart: [70, 40, 500, 216] };
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const ANAHTARLAMA_NARROW: AnahtarlamaLayout = { width: 400, height: 288, font: 12, xs: [38, 146, 254, 362], y: 86, node: 20, lane: 4, boxY: 162, bars: [8, 208, 384, 76], chart: [50, 30, 334, 140] };
// Gönderenle alıcının dizüstü çiziminin ölçeği.
export const laptopScale = (v: AnahtarlamaLayout) => (v.width > 500 ? 1.7 : 1.3);
export const boxWidth = (v: AnahtarlamaLayout) => (v.width > 500 ? 116 : 70);
export const barLabelWidth = (v: AnahtarlamaLayout) => (v.width > 500 ? 150 : 136);
export const BAR_TAIL = 70;
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/anahtarlama-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  if (stage.show === 'dagilim') {
    const vars = { users: p.users, active: p.active, channels: CHANNELS };
    if (p.users <= CHANNELS) return { title: part('b-dagilim', vars), body: [part('dagilim-sigar', vars)] };
    const o = overflowOf(p.users, p.active);
    const ratio = Math.round((p.users / CHANNELS) * 10) / 10;
    return { title: part('b-dagilim', vars), body: [part('dagilim', { ...vars, ratio }), part(o < TINY ? 'olasilik-kucuk' : 'olasilik', { ...vars, p: percentText(o) })] };
  }
  if (stage.mode === 'devre') {
    return {
      title: part('b-devre'),
      body: [part('devre', { setup: SETUP_S, kbit: CHANNEL_MBIT * 1000, channels: CHANNELS, data: secondsText(MESSAGE_MBIT / CHANNEL_MBIT), time: secondsText(circuitTime()) })],
    };
  }
  const vars = { packets: p.packets, size: Math.round((MESSAGE_MBIT / p.packets) * 1000), slot: secondsText(packetSlot(p.packets)), links: LINKS, time: secondsText(packetTime(p.packets)), whole: secondsText(packetTime(1)) };
  return { title: part('b-paket', vars), body: [part(p.packets === 1 ? 'paket-tek' : 'paket', vars)] };
}

export interface AnahtarlamaLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): AnahtarlamaLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
