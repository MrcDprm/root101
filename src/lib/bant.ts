import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Bant genişliği, veri hızı ve gecikme: A aynı mesajı B'ye iki bağlantıdan gönderir. Uydu bağlantısı hızlıdır ama sinyal
// 36000 km yükseklikteki uyduya çıkıp iner; fiber hat yavaştır ama kısadır. Her bağlantıda iki süre vardır: iletim
// gecikmesi, A'nın bütün bitleri hatta vermesi, mesaj boyu bölü hız; yayılma gecikmesi, bir bitin yolu katetmesi, uzunluk
// bölü sinyal hızı. Son bit iletim bittiğinde yola çıkar ve yayılma kadar sonra varır. Hesap kesindir, rastgelelik yoktur.

export type Size = 'kucuk' | 'orta' | 'buyuk';
export type SatRate = 20 | 50 | 100;
export type FiberRate = 10 | 100 | 1000;
export const SIZES: readonly Size[] = ['kucuk', 'orta', 'buyuk'];
export const SAT_RATES: readonly SatRate[] = [20, 50, 100];
export const FIBER_RATES: readonly FiberRate[] = [10, 100, 1000];
// Ağda boyutlar ondalıktır: 1 KB 1000 bayt, 1 MB 1000000 bayt.
export const SIZE_BITS: Readonly<Record<Size, number>> = { kucuk: 80_000, orta: 8_000_000, buyuk: 80_000_000 };
export const SIZE_NAMES: Readonly<Record<Size, string>> = { kucuk: '10 KB', orta: '1 MB', buyuk: '10 MB' };

export interface BantParams {
  readonly size: Size;
  readonly sat: SatRate;
  readonly fiber: FiberRate;
}
export const BANT_DEFAULT: BantParams = { size: 'orta', sat: 50, fiber: 10 };
export const sameParams = (a: BantParams, b: BantParams) => a.size === b.size && a.sat === b.sat && a.fiber === b.fiber;
export const ALL_PARAMS: readonly BantParams[] = SIZES.flatMap((size) => SAT_RATES.flatMap((sat) => FIBER_RATES.map((fiber) => ({ size, sat, fiber }))));

export type Link = 'uydu' | 'fiber';
export const LINKS: readonly Link[] = ['uydu', 'fiber'];
// Uydu 36000 km yükseklikte; sinyal çıkıp iner, havada ışık hızıyla, 300000 km/s. Fiberde ışık camın içinde 200000 km/s.
export const DISTANCE_KM: Readonly<Record<Link, number>> = { uydu: 72_000, fiber: 2_000 };
export const SPEED_KM_S: Readonly<Record<Link, number>> = { uydu: 300_000, fiber: 200_000 };
export const propagationMs = (link: Link) => (DISTANCE_KM[link] / SPEED_KM_S[link]) * 1000;

export interface LinkRun {
  readonly link: Link;
  // Mbit/s.
  readonly rate: number;
  // Yayılma, iletim ve toplam süre, ms.
  readonly prop: number;
  readonly trans: number;
  readonly total: number;
  // Yola aynı anda sığan bit: hız çarpı yayılma gecikmesi.
  readonly bdp: number;
  // Etkin veri hızı, Mbit/s: mesaj boyu bölü toplam süre.
  readonly throughput: number;
}

export type EventKind = 'son' | 'ilk' | 'bitti';
export interface BantEvent {
  readonly link: Link;
  readonly kind: EventKind;
  readonly t: number;
}

export interface BantRun {
  readonly params: BantParams;
  readonly bits: number;
  readonly links: Readonly<Record<Link, LinkRun>>;
  // Altı olay zaman sırasıyla: her bağlantıda son bitin çıkışı, ilk bitin varışı, son bitin varışı.
  readonly events: readonly BantEvent[];
  readonly winner: Link;
}

const KIND_ORDER: readonly EventKind[] = ['son', 'ilk', 'bitti'];

export function simulate(params: BantParams): BantRun {
  const bits = SIZE_BITS[params.size];
  const make = (link: Link, rate: number): LinkRun => {
    const prop = propagationMs(link);
    const trans = bits / (rate * 1000);
    const total = prop + trans;
    return { link, rate, prop, trans, total, bdp: rate * 1000 * prop, throughput: bits / total / 1000 };
  };
  const links = { uydu: make('uydu', params.sat), fiber: make('fiber', params.fiber) };
  const events = LINKS.flatMap((link): BantEvent[] => {
    const l = links[link];
    return [
      { link, kind: 'son', t: l.trans },
      { link, kind: 'ilk', t: l.prop },
      { link, kind: 'bitti', t: l.total },
    ];
  }).sort((a, b) => a.t - b.t || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || LINKS.indexOf(a.link) - LINKS.indexOf(b.link));
  return { params, bits, links, events, winner: links.uydu.total < links.fiber.total ? 'uydu' : 'fiber' };
}

// Bir bağlantının t anındaki durumu. sent, A'nın hatta verdiği; received, B'ye varan kısım, ikisi de 0 ile 1 arası.
// front ve tail mesajın yoldaki ön ve arka ucu, yolun başı 0, sonu 1; mesaj yolda değilse null.
export interface LinkState {
  readonly sent: number;
  readonly received: number;
  readonly front: number | null;
  readonly tail: number | null;
  readonly inFlight: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function linkAt(run: BantRun, link: Link, t: number): LinkState {
  const l = run.links[link];
  // Olay anlarında kayan nokta yuvarlaması orana 0,9999 gibi değerler verir; olayın anı geldiyse oran tam 1 olur.
  const sent = t >= l.trans - 1e-9 ? 1 : clamp01(t / l.trans);
  const received = t >= l.total - 1e-9 ? 1 : clamp01((t - l.prop) / l.trans);
  const onWire = t > 0 && t < l.total - 1e-9;
  return {
    sent,
    received,
    front: onWire ? clamp01(t / l.prop) : null,
    tail: onWire ? clamp01((t - l.trans) / l.prop) : null,
    inFlight: (sent - received) * run.bits,
  };
}

export const STAGES = ['kurulum', 'olay1', 'olay2', 'olay3', 'olay4', 'olay5', 'olay6', 'sonuc'] as const;
export type Stage = (typeof STAGES)[number];
export const STEP_MS = 2400;

const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export function lesson() {
  return { run: simulate(BANT_DEFAULT), timeline: clockTimeline(STAGES) };
}

// Bir anda sahnede görünenler. Olay adımlarında saat bir önceki olayın anından bu olayın anına ilerler; done, anı geçmiş
// olayların sayısı; current, bu adımın olayı.
export interface BantFrame {
  readonly stage: Stage;
  readonly t: number;
  readonly done: number;
  readonly current: BantEvent | null;
}
export function frameAt(run: BantRun, now: number): BantFrame {
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), STAGES.length - 1);
  const p = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = STAGES[step] as Stage;
  const ev = run.events;
  const end = ev[ev.length - 1] as BantEvent;
  if (stage === 'kurulum') return { stage, t: 0, done: 0, current: null };
  if (stage === 'sonuc') return { stage, t: end.t, done: ev.length, current: null };
  const k = step - 1;
  const from = k === 0 ? 0 : (ev[k - 1] as BantEvent).t;
  const event = ev[k] as BantEvent;
  return { stage, t: from + (event.t - from) * p, done: p >= 1 ? k + 1 : k, current: event };
}

// Sayılar dile bağlı olmadan yazılır; Türkçede ondalık ayırıcıyı localNumbers değiştirir.
export const fmt = (x: number) => String(Math.round(x * 100) / 100);
export const fmtRate = (x: number) => String(x < 1 ? Math.round(x * 100) / 100 : Math.round(x * 10) / 10);
export const bitsText = (b: number) => (b >= 1e6 ? `${fmt(b / 1e6)} Mbit` : `${fmt(b / 1e3)} kbit`);

// Deneyin adım metinleri. Anahtarlar src/i18n/bant-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const other = (link: Link): Link => (link === 'uydu' ? 'fiber' : 'uydu');

function eventText(r: BantRun, e: BantEvent): LabText {
  const l = r.links[e.link];
  const s = linkAt(r, e.link, e.t);
  const size = SIZE_NAMES[r.params.size];
  switch (e.kind) {
    case 'son': {
      const body = [part('son', { size, bits: bitsText(r.bits), rate: l.rate, ms: fmt(l.trans) })];
      // Son bit çıktığında ilk bit varmadıysa mesajın tamamı yoldadır; vardıysa yolda hız çarpı yayılma kadar bit vardır.
      body.push(l.trans < l.prop ? part('son-havada', { bits: bitsText(r.bits), bdp: bitsText(l.bdp) }) : part('son-dolu', { bdp: bitsText(l.bdp) }));
      return { title: part(`b-son-${e.link}`), body };
    }
    case 'ilk': {
      const body = [part(`ilk-${e.link}`, { ms: fmt(l.prop) })];
      body.push(s.sent < 1 ? part('ilk-suruyor', { left: bitsText((1 - s.sent) * r.bits) }) : part('ilk-hepsi'));
      return { title: part(`b-ilk-${e.link}`), body };
    }
    case 'bitti': {
      const body = [part('bitti', { ms: fmt(l.total), p: fmt(l.prop), t: fmt(l.trans) })];
      const o = r.links[other(e.link)];
      body.push(e.link === r.winner ? part('bitti-once') : part('bitti-sonra', { diff: fmt(l.total - o.total) }));
      return { title: part(`b-bitti-${e.link}`), body };
    }
  }
}

function stageText(r: BantRun, stage: Stage): LabText {
  const { uydu, fiber } = r.links;
  if (stage === 'kurulum')
    return { title: part('b-basla'), body: [part('basla', { size: SIZE_NAMES[r.params.size], bits: bitsText(r.bits), sat: uydu.rate, fiber: fiber.rate })] };
  if (stage === 'sonuc') {
    const w = r.links[r.winner];
    const l = r.links[other(r.winner)];
    const body = [
      part('sonuc', { ts: fmt(uydu.total), tf: fmt(fiber.total), rs: fmtRate(uydu.throughput), rf: fmtRate(fiber.throughput), sat: uydu.rate, fiber: fiber.rate }),
    ];
    // Kazananın neden önde olduğu. Uydunun yolu hep daha uzundur: uydu ancak daha hızlıysa kazanır; fiber ya daha yavaş
    // olduğu halde gecikmesi kısa olduğu için, ya hızlar eşitken ya da hem hızlı hem kısa olduğu için kazanır.
    if (w.rate > l.rate && w.prop > l.prop) body.push(part('kazanan-hiz'));
    else if (w.rate < l.rate) body.push(part('kazanan-gecikme'));
    else if (w.rate === l.rate) body.push(part('kazanan-esit'));
    else body.push(part('kazanan-ikisi'));
    return { title: part('b-sonuc'), body };
  }
  return eventText(r, r.events[STAGES.indexOf(stage) - 1] as BantEvent);
}

export interface BantLab {
  readonly run: BantRun;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: BantParams, prefix = 'deney-'): BantLab {
  const run = simulate(p);
  return { run, timeline: clockTimeline(STAGES.map((s) => `${prefix}${s}`)), texts: STAGES.map((s) => stageText(run, s)) };
}

// Zaman ekseninin üst sınırı ve aralığı: aralık 1, 2 ya da 5 çarpı 10'un kuvveti; dört ile yedi aralık olacak en büyüğü.
export function timeTicks(max: number): { readonly top: number; readonly step: number } {
  const e0 = Math.floor(Math.log10(max));
  for (let e = e0 + 1; e >= e0 - 3; e--)
    for (const m of [5, 2, 1]) {
      const step = m * 10 ** e;
      const n = Math.ceil(max / step - 1e-9);
      if (n >= 4 && n <= 7) return { top: n * step, step };
    }
  return { top: max, step: max / 5 };
}

// Sahnenin yerleşimi. Üstte A ve B; aralarında iki yol: yukarıda uyduya çıkıp inen yol, aşağıda düz fiber hat. A'nın ve
// B'nin altında gönderilen ve alınan kısmın çubukları. Altta zaman çizelgesi: her bağlantı için A'nın gönderdiği ve B'nin
// aldığı aralık.
export interface BantLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly a: readonly [number, number];
  readonly b: readonly [number, number];
  readonly box: readonly [number, number];
  readonly sat: readonly [number, number];
  readonly fiberY: number;
  // Gönderilen ve alınan çubuklarının yazısının yüksekliği; çubuklar onun altında.
  readonly barY: number;
  readonly chartLabelY: number;
  // Çizelgenin sol ve sağ kenarı; her bağlantının adı şeritlerinin üstünde. Şeritler sırayla uydu gönderir, uydu alır,
  // fiber gönderir, fiber alır; lane şeridin kalınlığı.
  readonly left: number;
  readonly right: number;
  readonly heads: readonly [number, number];
  readonly lanes: readonly [number, number, number, number];
  readonly lane: number;
  readonly axisY: number;
}

export const BANT_WIDE: BantLayout = {
  width: 600,
  height: 410,
  font: 13,
  a: [64, 150],
  b: [536, 150],
  box: [96, 40],
  sat: [300, 46],
  fiberY: 162,
  barY: 190,
  chartLabelY: 234,
  left: 118,
  right: 586,
  heads: [256, 318],
  lanes: [272, 294, 334, 356],
  lane: 14,
  axisY: 378,
};

export const BANT_NARROW: BantLayout = {
  width: 400,
  height: 416,
  font: 12,
  a: [42, 150],
  b: [358, 150],
  box: [72, 40],
  sat: [200, 46],
  fiberY: 162,
  barY: 190,
  chartLabelY: 236,
  left: 92,
  right: 390,
  heads: [258, 320],
  lanes: [274, 296, 336, 358],
  lane: 14,
  axisY: 380,
};

// İki yolun noktaları: uydu yolu A'nın üstünden uyduya çıkar, B'nin üstüne iner; fiber A'nın sağından B'nin soluna gider.
export function pathOf(l: BantLayout, link: Link): readonly (readonly [number, number])[] {
  const [ax, ay] = l.a;
  const [bx, by] = l.b;
  const [w, h] = l.box;
  if (link === 'uydu') return [[ax + w / 4, ay - h / 2], l.sat, [bx - w / 4, by - h / 2]];
  return [[ax + w / 2, l.fiberY], [bx - w / 2, l.fiberY]];
}
export const pathLength = (pts: readonly (readonly [number, number])[]) =>
  pts.slice(1).reduce((s, p, i) => {
    const q = pts[i] as readonly [number, number];
    return s + Math.hypot(p[0] - q[0], p[1] - q[1]);
  }, 0);
// Yolun u kesiminin noktası, u 0 ile 1 arası; yol boyunca eşit adımlarla.
export function pointAt(pts: readonly (readonly [number, number])[], u: number): readonly [number, number] {
  let rest = clamp01(u) * pathLength(pts);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1] as readonly [number, number];
    const [x1, y1] = pts[i] as readonly [number, number];
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (rest <= d || i === pts.length - 1) {
      const k = d === 0 ? 0 : Math.min(1, rest / d);
      return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    }
    rest -= d;
  }
  return pts[0] as readonly [number, number];
}
// Yolun u0 ile u1 arasındaki parçası, köşeler dahil.
export function subPath(pts: readonly (readonly [number, number])[], u0: number, u1: number): (readonly [number, number])[] {
  const total = pathLength(pts);
  const out: (readonly [number, number])[] = [pointAt(pts, u0)];
  let acc = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i] as readonly [number, number];
    const q = pts[i - 1] as readonly [number, number];
    acc += Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (acc / total > u0 && acc / total < u1) out.push(p);
  }
  out.push(pointAt(pts, u1));
  return out;
}

export const textWidth = (text: string, font: number, mono = false) => [...text].length * font * (mono ? 0.62 : 0.6);
export const timeXOf = (l: BantLayout, top: number, t: number) => l.left + (Math.min(t, top) / top) * (l.right - l.left);
