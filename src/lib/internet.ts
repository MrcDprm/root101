import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İnternet mimarisi: internet ağların ağıdır. Evdeki bilgisayar bir erişim ağına bağlanır; erişim ağları bölgesel
// ağlardan, bölgesel ağlar 1. kademe ağlardan geçiş hizmeti satın alır. Müşteri sağlayıcısına öder; aynı düzeydeki iki
// ağ trafiği birbirine ücretsiz geçirebilir, buna eşleşme denir ve çoğu IXP'de yapılır. İçerik ağları da IXP'ye gelip
// kullanıcıya üst kademeye çıkmadan ulaşır. Model Kurose ve Ross'un 1.3.3 bölümündeki ağ yapılarından.

export type NetId = 'k1a' | 'k1b' | 'ba' | 'bb' | 'e1' | 'e2' | 'e3' | 'ia';
export const NETS: readonly NetId[] = ['k1a', 'k1b', 'ba', 'bb', 'e1', 'e2', 'e3', 'ia'];
// Paketin çıktığı ağ: evdeki bilgisayar Erişim 1'e bağlıdır.
export const SOURCE: NetId = 'e1';
export const TARGETS = ['e2', 'e3', 'ia'] as const;
export type Target = (typeof TARGETS)[number];
// Ağların uçlarındaki cihazlar: ev, kampüs, telefon ve video sunucusu.
export type DeviceId = 'ev' | 'kampus' | 'telefon' | 'video';
export const DEVICE_OF: Readonly<Partial<Record<NetId, DeviceId>>> = { e1: 'ev', e2: 'kampus', e3: 'telefon', ia: 'video' };

// Yapılar: yalnız hiyerarşi, bölgesel ağların IXP'de eşleşmesi, içerik ağının da IXP'ye gelmesi.
export const MODES = ['hiyerarsi', 'esleme', 'icerik'] as const;
export type Mode = (typeof MODES)[number];
export const CUTS = ['yok', 'ba-k1a', 'ba-k1b'] as const;
export type Cut = (typeof CUTS)[number];

export interface Params {
  readonly target: Target;
  readonly mode: Mode;
  readonly cut: Cut;
}

// Bağlantılar. c2p'de a müşteri, b sağlayıcıdır ve a b'ye öder; p2p eşleşmedir, ücret yoktur. ixp: eşleşme IXP'de
// yapılır ve bağlantı yalnız from yapısından itibaren vardır.
export type Rel = 'c2p' | 'p2p';
export interface Link {
  readonly id: string;
  readonly a: NetId;
  readonly b: NetId;
  readonly rel: Rel;
  readonly ixp?: boolean;
  readonly from?: Mode;
}
export const LINKS: readonly Link[] = [
  { id: 'e1-ba', a: 'e1', b: 'ba', rel: 'c2p' },
  { id: 'e2-ba', a: 'e2', b: 'ba', rel: 'c2p' },
  { id: 'e3-bb', a: 'e3', b: 'bb', rel: 'c2p' },
  { id: 'ia-bb', a: 'ia', b: 'bb', rel: 'c2p' },
  { id: 'ba-k1a', a: 'ba', b: 'k1a', rel: 'c2p' },
  { id: 'ba-k1b', a: 'ba', b: 'k1b', rel: 'c2p' },
  { id: 'bb-k1b', a: 'bb', b: 'k1b', rel: 'c2p' },
  { id: 'k1a-k1b', a: 'k1a', b: 'k1b', rel: 'p2p' },
  { id: 'ba-bb', a: 'ba', b: 'bb', rel: 'p2p', ixp: true, from: 'esleme' },
  { id: 'ba-ia', a: 'ba', b: 'ia', rel: 'p2p', ixp: true, from: 'icerik' },
  { id: 'bb-ia', a: 'bb', b: 'ia', rel: 'p2p', ixp: true, from: 'icerik' },
];
const rank = (m: Mode) => MODES.indexOf(m);
export const linkOn = (l: Link, mode: Mode, cut: Cut) => l.id !== cut && (!l.from || rank(mode) >= rank(l.from));

// Yoldaki bir adım: bir bağlantı ve paketin o bağlantıda gittiği yön. up: müşteriden sağlayıcıya, down: sağlayıcıdan
// müşteriye, peer: eşleşme.
export type Dir = 'up' | 'down' | 'peer';
export interface Hop {
  readonly link: Link;
  readonly from: NetId;
  readonly to: NetId;
  readonly dir: Dir;
}
export interface Route {
  readonly nets: readonly NetId[];
  readonly hops: readonly Hop[];
  readonly paid: number;
  readonly peer: number;
}

// Vadisiz yol: paket önce sağlayıcılara çıkar, en çok bir eşleşmeden geçer, sonra müşterilere iner. Bir ağ müşterisinin
// trafiğini taşır ama iki sağlayıcısı ya da iki eşi arasında bedava geçiş yapmaz; bu yüzden aşağı inen yol bir daha
// çıkmaz. Uygun yollardan en az bağlantılısı seçilir; deneyin her ayarında bu yol tektir.
export function routeOf(target: NetId, mode: Mode, cut: Cut, source: NetId = SOURCE): Route | null {
  const links = LINKS.filter((l) => linkOn(l, mode, cut));
  let best: Route | null = null;
  const walk = (at: NetId, phase: 0 | 1, nets: NetId[], hops: Hop[]) => {
    if (at === target) {
      const peer = hops.filter((h) => h.dir === 'peer').length;
      const r: Route = { nets: [...nets], hops: [...hops], paid: hops.length - peer, peer };
      if (!best || r.hops.length < best.hops.length) best = r;
      return;
    }
    for (const l of links) {
      if (l.a !== at && l.b !== at) continue;
      const to = l.a === at ? l.b : l.a;
      if (nets.includes(to)) continue;
      const dir: Dir = l.rel === 'p2p' ? 'peer' : l.a === at ? 'up' : 'down';
      // Çıkış evresinde her yön serbesttir; eşleşme ya da iniş başlayınca yalnız iniş kalır.
      if (phase === 1 && dir !== 'down') continue;
      walk(to, dir === 'up' ? 0 : 1, [...nets, to], [...hops, { link: l, from: at, to, dir }]);
    }
  };
  walk(source, 0, [source], []);
  return best;
}
export const BASE: Pick<Params, 'mode' | 'cut'> = { mode: 'hiyerarsi', cut: 'yok' };
export const baseRoute = (target: Target) => routeOf(target, BASE.mode, BASE.cut) as Route;
// Doğrudan bağlantıyla n ağı birbirine bağlamak için gereken hat sayısı.
export const meshLinks = (n: number) => (n * (n - 1)) / 2;
export const MESH_NETS = 4;

// Adımlar: erisim yalnız erişim ağlarını gösterir, mesh doğrudan bağlantıları, yol paketin yolunu, karsilastir yolu
// yalnız hiyerarşinin yoluyla yan yana, ozet bütün yapıyı.
export type Show = 'erisim' | 'mesh' | 'yol' | 'karsilastir' | 'ozet';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_PARAMS: Params = { target: 'e3', mode: 'hiyerarsi', cut: 'yok' };
const L = LESSON_PARAMS;
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'erisim', p: L },
  { id: 'dogrudan', show: 'mesh', p: L },
  { id: 'hiyerarsi', show: 'yol', p: L },
  { id: 'coklu', show: 'yol', p: { ...L, cut: 'ba-k1b' } },
  { id: 'ixp', show: 'yol', p: { ...L, mode: 'esleme' } },
  { id: 'icerik', show: 'karsilastir', p: { target: 'ia', mode: 'icerik', cut: 'yok' } },
  { id: 'ozet', show: 'ozet', p: { target: 'ia', mode: 'icerik', cut: 'yok' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'yol', show: 'yol', p },
  { id: 'karsilastir', show: 'karsilastir', p },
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
  // Paketin yolda aldığı pay, 0 ile 1 arası.
  readonly t: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const q = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  if (step === 0) return { step, stage, prev: stage, fade: 1, t: 1 };
  return { step, stage, prev, fade: clamp01(q / FADE), t: clamp01((q - FADE) / (1 - FADE)) };
}

// Sahne yerleşimi. Ağlar kutudur; kutunun genişliği adına göre hesaplanır. Cihazlar erişim ağlarının ve içerik ağının
// altında durur.
export interface InternetLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Satır adları, 1. kademe, bölgesel ve erişim, solda yazılır mı.
  readonly rowLabels: boolean;
  readonly at: Readonly<Record<NetId | 'ixp', readonly [number, number]>>;
  readonly boxH: number;
  readonly devY: number;
  readonly bars: readonly [number, number, number, number];
}
export const INTERNET_WIDE: InternetLayout = {
  width: 600,
  height: 400,
  font: 12,
  rowLabels: true,
  at: { k1a: [230, 56], k1b: [430, 56], ba: [160, 128], bb: [470, 128], ixp: [314, 162], e1: [110, 196], e2: [230, 196], ia: [400, 196], e3: [530, 196] },
  boxH: 30,
  devY: 234,
  bars: [16, 296, 568, 96],
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const INTERNET_NARROW: InternetLayout = {
  width: 400,
  height: 288,
  font: 11,
  rowLabels: false,
  at: { k1a: [150, 46], k1b: [290, 46], ba: [100, 88], bb: [320, 88], ixp: [210, 110], e1: [50, 132], e2: [140, 132], ia: [258, 132], e3: [360, 132] },
  boxH: 22,
  devY: 160,
  bars: [8, 200, 384, 84],
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const boxWidth = (label: string, v: InternetLayout) => textWidth(label, v.font) + (v.width > 500 ? 18 : 12);
export const IXP_BOX = { w: 40, h: 20 } as const;
// Alt kartın satırlarında bir bağlantının genişliği.
export const segmentWidth = (v: InternetLayout) => (v.width > 500 ? 44 : 30);
export const barLabelWidth = (v: InternetLayout) => (v.width > 500 ? 132 : 126);

// Yolun sahnedeki noktaları: kaynak cihazdan başlar, IXP'deki eşleşmede IXP'nin ortasından geçer, hedef cihazda biter.
export function routePoints(r: Route, v: InternetLayout): [number, number][] {
  const first = r.nets[0] as NetId;
  const last = r.nets[r.nets.length - 1] as NetId;
  const pts: [number, number][] = [[v.at[first][0], v.devY], [...v.at[first]]];
  for (const h of r.hops) {
    if (h.link.ixp) pts.push([...v.at.ixp]);
    pts.push([...v.at[h.to]]);
  }
  pts.push([v.at[last][0], v.devY]);
  return pts;
}
export function polylineLength(pts: readonly (readonly [number, number])[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return s;
}
// Yolun t payındaki nokta.
export function pointAt(pts: readonly (readonly [number, number])[], t: number): [number, number] {
  const total = polylineLength(pts);
  let left = clamp01(t) * total;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!;
    const [bx, by] = pts[i]!;
    const d = Math.hypot(bx - ax, by - ay);
    if (left <= d || i === pts.length - 1) {
      const k = d === 0 ? 1 : Math.min(1, left / d);
      return [ax + (bx - ax) * k, ay + (by - ay) * k];
    }
    left -= d;
  }
  return [...(pts[pts.length - 1] ?? [0, 0])];
}

// Deneyin adım metinleri; anahtarlar src/i18n/internet-deney.ts'tedir. @ ile başlayan değer ağın ya da cihazın adına
// çevrilir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const usesTier1 = (r: Route) => r.nets.some((n) => n === 'k1a' || n === 'k1b');
export const sameRoute = (a: Route, b: Route) => a.nets.join() === b.nets.join();
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const r = routeOf(p.target, p.mode, p.cut) as Route;
  const base = baseRoute(p.target);
  const vars = {
    dest: `@${DEVICE_OF[p.target]}`,
    path: r.nets.map((n) => `@${n}`).join('|'),
    n: r.hops.length,
    paid: r.paid,
    peer: r.peer,
    bn: base.hops.length,
    bpaid: base.paid,
    cut: `@${p.cut}`,
  };
  if (stage.show === 'yol') {
    const body = [part('yol', vars), part(r.peer === 0 ? 'ucret-hepsi' : 'ucret-esleme', vars)];
    if (!usesTier1(r)) body.push(part('kademesiz'));
    if (p.cut !== 'yok') body.push(part(sameRoute(r, routeOf(p.target, p.mode, 'yok') as Route) ? 'kopuk-yolda-degil' : 'kopuk-yedek', vars));
    return { title: part('b-yol'), body };
  }
  return { title: part('b-karsilastir'), body: [part(sameRoute(r, base) ? 'ayni' : 'fark', vars)] };
}

export interface InternetLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): InternetLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
