import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Topolojiler: aynı bilgisayarlar beş biçimde bağlanır, veri yolu, yıldız, halka, çift halka ve tam örgü. Her biçimde A
// hedefe bir mesaj gönderir; sonra bir kablo kesilir ya da bir cihaz kapanır ve mesajın yine ulaşıp ulaşmadığı görülür.
// Arızaların sonucu Forouzan'ın anlattığı gibidir: veri yolunda kesik kablonun ucu sinyali geri yansıtır ve bütün kablo
// bozulur; basit halkada veri tek yönde döndüğü için kesik, arkasındaki bütün bilgisayarları keser; yıldızda yalnız kesik
// kablonun bilgisayarı düşer ama merkez kapanırsa herkes düşer; çift halkada ve örgüde mesaj başka bir yoldan gider.

export type Topo = 'yol' | 'yildiz' | 'halka' | 'cift' | 'orgu';
export const TOPOS: readonly Topo[] = ['yol', 'yildiz', 'halka', 'cift', 'orgu'];
export type Fault = 'yok' | 'kablo' | 'cihaz' | 'merkez';
export const FAULTS: readonly Fault[] = ['yok', 'kablo', 'cihaz', 'merkez'];
// Merkez yalnız yıldızda vardır.
export const faultsFor = (topo: Topo): readonly Fault[] => (topo === 'yildiz' ? FAULTS : FAULTS.filter((f) => f !== 'merkez'));
export const SIZES = [4, 6, 8] as const;
export type Size = (typeof SIZES)[number];

const LETTERS = 'ABCDEFGH';
// Yıldızın merkezindeki anahtar.
export const HUB = 'S';
export const nodesOf = (n: number) => [...LETTERS.slice(0, n)];

export interface Net {
  readonly topo: Topo;
  readonly n: Size;
  // Hedef bilgisayarın harfi; kaynak hep A'dır.
  readonly target: string;
  readonly fault: Fault;
}
export const LESSON_NET: Net = { topo: 'yildiz', n: 6, target: 'D', fault: 'yok' };
export const targetsOf = (n: number) => nodesOf(n).slice(1);

// Bağlantılar iki ucun adıyla yazılır, örneğin B-C; harfler alfabe sırasında, anahtar sonda.
export interface Link {
  readonly id: string;
  readonly a: string;
  readonly b: string;
}
const link = (a: string, b: string): Link => {
  const [x, y] = b === HUB || (a !== HUB && a < b) ? [a, b] : [b, a];
  return { id: `${x}-${y}`, a: x, b: y };
};
export function linksOf(topo: Topo, n: number): Link[] {
  const ns = nodesOf(n);
  if (topo === 'yildiz') return ns.map((x) => link(x, HUB));
  if (topo === 'orgu') return ns.flatMap((x, i) => ns.slice(i + 1).map((y) => link(x, y)));
  // Veri yolunda bağlantılar ana kablonun iki dokunma noktası arasındaki parçalarıdır; halkada son bilgisayar A'ya bağlanır.
  const ring = topo !== 'yol';
  return ns.slice(0, ring ? n : n - 1).map((x, i) => link(x, ns[(i + 1) % n] as string));
}

// Kablo sayısı: veri yolunda tek ana kablo; çift halkada her komşu arasında iki kablo.
export function cablesOf(topo: Topo, n: number): number {
  if (topo === 'yol') return 1;
  if (topo === 'yildiz' || topo === 'halka') return n;
  if (topo === 'cift') return 2 * n;
  return (n * (n - 1)) / 2;
}
// Bir bilgisayardaki bağlantı noktası sayısı.
export function portsOf(topo: Topo, n: number): number {
  if (topo === 'yol' || topo === 'yildiz') return 1;
  if (topo === 'halka') return 2;
  if (topo === 'cift') return 4;
  return n - 1;
}

// Arızanın yeri sabittir; böylece metin nerede olduğunu söyleyebilir. Kesik kablo veri yolunda ve halkalarda B ile C
// arasındadır, yıldızda anahtar ile C arasında, örgüde A ile hedef arasındaki doğrudan kablodur. Kapanan cihaz B'dir.
export function faultLink(net: Net): string | null {
  if (net.fault !== 'kablo') return null;
  if (net.topo === 'yildiz') return `C-${HUB}`;
  if (net.topo === 'orgu') return link('A', net.target).id;
  return 'B-C';
}
export function faultNode(net: Net): string | null {
  if (net.fault === 'cihaz') return 'B';
  if (net.fault === 'merkez' && net.topo === 'yildiz') return HUB;
  return null;
}

// Komşular; çift halkada önce saat yönündeki komşu denenir, böylece eşit uzunluktaki iki yoldan saat yönündeki seçilir.
function neighbors(topo: Topo, n: number, x: string, cutLink: string | null, down: string | null): string[] {
  const ns = nodesOf(n);
  const ok = (y: string) => y !== down && link(x, y).id !== cutLink;
  if (topo === 'yildiz') return (x === HUB ? ns : [HUB]).filter(ok);
  if (topo === 'orgu') return ns.filter((y) => y !== x).filter(ok);
  const i = ns.indexOf(x);
  const next = ns[(i + 1) % n] as string;
  const prev = ns[(i + n - 1) % n] as string;
  if (topo === 'halka') return [next].filter(ok);
  return [next, prev].filter(ok);
}

function bfs(topo: Topo, n: number, to: string, cutLink: string | null, down: string | null): string[] | null {
  if (to === down || down === 'A') return null;
  const prev = new Map<string, string>([['A', '']]);
  const queue = ['A'];
  while (queue.length > 0) {
    const x = queue.shift() as string;
    if (x === to) break;
    for (const y of neighbors(topo, n, x, cutLink, down)) {
      if (prev.has(y)) continue;
      prev.set(y, x);
      queue.push(y);
    }
  }
  if (!prev.has(to)) return null;
  const path = [to];
  while (path[0] !== 'A') path.unshift(prev.get(path[0] as string) as string);
  return path;
}

// Arıza yokken mesajın gideceği yol. Veri yolunda sinyal kabloya verilir ve doğrudan hedefe ulaşır.
export function intendedPath(net: Net): string[] {
  if (net.topo === 'yol') return ['A', net.target];
  return bfs(net.topo, net.n, net.target, null, null) as string[];
}

export interface Delivery {
  readonly ok: boolean;
  // Mesajın izlediği yol; ulaşamazsa durduğu yere kadar.
  readonly path: readonly string[];
  // Mesajın durduğu yer: kesik kablo ya da kapalı cihaz. Ulaştıysa null.
  readonly stop: { readonly link: string } | { readonly node: string } | null;
  // Veri yolunda tek aktarım bir atlamadır.
  readonly hops: number;
}

export function deliver(net: Net): Delivery {
  const cut = faultLink(net);
  const down = faultNode(net);
  if (net.topo === 'yol') {
    // Kesik kablo yansıma yüzünden bütün kabloyu bozar; kapalı bilgisayar pasif bağlı olduğu için yalnız kendisini düşürür.
    if (cut) return { ok: false, path: ['A'], stop: { link: cut }, hops: 0 };
    if (down === net.target) return { ok: false, path: ['A', net.target], stop: { node: net.target }, hops: 0 };
    return { ok: true, path: ['A', net.target], stop: null, hops: 1 };
  }
  const found = bfs(net.topo, net.n, net.target, cut, down);
  if (found) return { ok: true, path: found, stop: null, hops: found.length - 1 };
  // Ulaşamayan mesaj arızasız yolunu izler ve ilk arızada durur.
  const want = intendedPath(net);
  for (let i = 1; i < want.length; i++) {
    const a = want[i - 1] as string;
    const b = want[i] as string;
    if (link(a, b).id === cut) return { ok: false, path: want.slice(0, i), stop: { link: cut }, hops: 0 };
    if (b === down) return { ok: false, path: want.slice(0, i + 1), stop: { node: b }, hops: 0 };
  }
  // Halkada arıza mesajın yolunda değilse mesaj yine de ulaşır; bfs bunu bulur, buraya gelinmez.
  throw new Error('Ulaşamayan mesajın yolunda arıza yok');
}

// A'nın ulaşabildiği bilgisayarlar.
export const reachOf = (net: Net) => targetsOf(net.n).filter((t) => deliver({ ...net, target: t }).ok);

// Adımlar. Her adım bir ağı gösterir: bos yalnız bilgisayarları, kurulum bağlantıları, gonder bir mesajı, ozet sonucu.
export type Show = 'bos' | 'kurulum' | 'gonder' | 'ozet';
export interface Stage {
  readonly id: string;
  readonly net: Net;
  readonly show: Show;
}

const L = LESSON_NET;
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'baslangic', net: { ...L, topo: 'halka' }, show: 'bos' },
  { id: 'yol', net: { ...L, topo: 'yol' }, show: 'gonder' },
  { id: 'yol-ariza', net: { ...L, topo: 'yol', fault: 'kablo' }, show: 'gonder' },
  { id: 'yildiz', net: L, show: 'gonder' },
  { id: 'yildiz-ariza', net: { ...L, fault: 'kablo' }, show: 'gonder' },
  { id: 'halka', net: { ...L, topo: 'halka' }, show: 'gonder' },
  { id: 'halka-ariza', net: { ...L, topo: 'halka', fault: 'kablo' }, show: 'gonder' },
  { id: 'cift', net: { ...L, topo: 'cift', fault: 'kablo' }, show: 'gonder' },
  { id: 'orgu', net: { ...L, topo: 'orgu' }, show: 'gonder' },
  { id: 'orgu-ariza', net: { ...L, topo: 'orgu', fault: 'kablo' }, show: 'gonder' },
  { id: 'ozet', net: L, show: 'ozet' },
];

export function experimentStages(net: Net): Stage[] {
  const clean = { ...net, fault: 'yok' as const };
  return [
    { id: 'kurulum', net: clean, show: 'kurulum' },
    { id: 'gonder', net: clean, show: 'gonder' },
    ...(net.fault === 'yok' ? [] : [{ id: 'ariza', net, show: 'gonder' as const }]),
    { id: 'ozet', net, show: 'ozet' },
  ];
}

export const STEP_MS = 3000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export function lesson() {
  return { stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) };
}

// Adımın ilk MORPH kısmında bilgisayarlar yeni yerlerine kayar ve kablolar belirir; kalan kısımda mesaj gider.
export const MORPH = 0.3;
export interface TopoFrame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  // 0 ile 1 arası: yerleşimin geçişi ve mesajın ilerlemesi.
  readonly morph: number;
  readonly msg: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): TopoFrame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const p = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  if (step === 0) return { step, stage, prev: stage, morph: 1, msg: 1 };
  return { step, stage, prev, morph: clamp01(p / MORPH), msg: clamp01((p - MORPH) / (1 - MORPH)) };
}

// Çizim alanı: halka, yıldız ve örgüde bilgisayarlar bir elipsin üstünde, A tepede ve saat yönünde; yıldızın anahtarı
// ortada. Veri yolunda ana kablo yatay, bilgisayarlar sırayla üstünde ve altında. Genişte alan kare ve elips çemberdir;
// telefonda alan basıktır ki sahne ekranın yarısını geçmesin.
export interface TopoArea {
  readonly width: number;
  readonly height: number;
  readonly center: readonly [number, number];
  // Elipsin yatay ve dikey yarıçapı.
  readonly rx: number;
  readonly ry: number;
  readonly bus: { readonly y: number; readonly x0: number; readonly x1: number; readonly up: number; readonly down: number };
}
export const AREA_WIDE: TopoArea = { width: 400, height: 400, center: [200, 206], rx: 140, ry: 140, bus: { y: 206, x0: 22, x1: 378, up: 116, down: 296 } };
export const AREA_NARROW: TopoArea = { width: 400, height: 220, center: [200, 114], rx: 150, ry: 80, bus: { y: 114, x0: 22, x1: 378, up: 58, down: 170 } };

export function busTap(n: number, i: number, g: TopoArea = AREA_WIDE): number {
  return 56 + (i * (g.width - 112)) / (n - 1);
}
export function posOf(topo: Topo, n: number, id: string, g: TopoArea = AREA_WIDE): readonly [number, number] {
  if (id === HUB) return g.center;
  const i = LETTERS.indexOf(id);
  if (topo === 'yol') return [busTap(n, i, g), i % 2 === 0 ? g.bus.up : g.bus.down];
  const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
  return [g.center[0] + g.rx * Math.cos(a), g.center[1] + g.ry * Math.sin(a)];
}

// Sahnenin yerleşimi: çizim alanı ve yanında kablo sayılarının çubukları; telefonda altında beş küçük kutu.
export interface TopoLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Çizim alanının sol üst köşesi ve alanın kendisi.
  readonly area: readonly [number, number];
  readonly geom: TopoArea;
  // Çubuk panelinin kutusu: x, y, genişlik, yükseklik.
  readonly panel: readonly [number, number, number, number];
  // Çubuk satırları üst üste mi, yoksa ad ve çubuk aynı satırda mı.
  readonly stacked: boolean;
}
export const TOPO_WIDE: TopoLayout = { width: 600, height: 400, font: 13, area: [0, 0], geom: AREA_WIDE, panel: [414, 0, 182, 400], stacked: true };
export const TOPO_NARROW: TopoLayout = { width: 400, height: 268, font: 12, area: [0, 0], geom: AREA_NARROW, panel: [0, 224, 400, 44], stacked: false };
// Panelde her biçimin kutusu: genişte alt alta çubuk satırları, telefonda yan yana kutular.
export function barRows(v: TopoLayout) {
  const [x, y, w, h] = v.panel;
  if (!v.stacked) {
    const cw = w / TOPOS.length;
    return TOPOS.map((topo, i) => ({ topo, x: x + i * cw + 1, y, w: cw - 2, h }));
  }
  return TOPOS.map((topo, i) => ({ topo, x, y: y + 44 + i * 50, w, h: 50 }));
}
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/topoloji-deney.ts'tedir. @S anahtarın adına çevrilir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const pathList = (path: readonly string[]) => path.map((x) => (x === HUB ? `@${HUB}` : x)).join('|');

function sendText(stage: Stage): LabText {
  const net = stage.net;
  const d = deliver(net);
  const vars = { target: net.target, hops: d.hops, list: pathList(d.path) };
  const body: TextPart[] = [];
  if (net.fault === 'yok') {
    body.push(part(`gonder-${net.topo}`, vars));
    return { title: part('b-gonder', vars), body };
  }
  const cut = faultLink(net);
  const where: Record<string, string> = cut ? { a: cut.split('-')[0] as string, b: cut.split('-')[1] as string } : {};
  body.push(part(`ariza-${net.topo}-${net.fault}`, { ...vars, ...where, node: faultNode(net) ?? '' }));
  if (d.ok) body.push(part(net.topo === 'yol' ? 'sonuc-yol-ok' : 'sonuc-ok', vars));
  else if (net.topo !== 'yol' || net.fault !== 'kablo') body.push(part('sonuc-yok', vars));
  return { title: part(`b-ariza-${net.fault}`), body };
}

function stageText(stage: Stage): LabText {
  const net = stage.net;
  const vars = { n: net.n, cables: cablesOf(net.topo, net.n), ports: portsOf(net.topo, net.n), m: net.n - 1 };
  if (stage.show === 'kurulum') return { title: part(`b-${net.topo}`, vars), body: [part(`kurulum-${net.topo}`, vars)] };
  if (stage.show === 'gonder') return sendText(stage);
  const reach = reachOf(net);
  return {
    title: part('b-ozet'),
    body: [part('ozet', { ...vars, reach: reach.length }), part(`ozet-${net.topo}`)],
  };
}

export interface TopoLab {
  readonly net: Net;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(net: Net, prefix = 'deney-'): TopoLab {
  const stages = experimentStages(net);
  return { net, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
