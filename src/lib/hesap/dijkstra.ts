import type { SceneState, Step, Timeline } from '@root101/cekirdek';
import type { SceneSpec, Vec3 } from '@root101/cizim';
import type { InputEdit } from './duzenleme.ts';

// Link state yönlendirmede her router bütün ağın haritasını bilir ve Dijkstra ile kendinden herkese en kısa yolları hesaplar.
// Graf Kurose ve Ross 5.2.1'deki altı düğümlü örnektir; kullanıcı maliyetleri ve kaynağı değiştirebilir.

export const NODES = ['u', 'v', 'w', 'x', 'y', 'z'] as const;
export type Node = (typeof NODES)[number];
export const LINKS = ['uv', 'ux', 'uw', 'vx', 'vw', 'wx', 'wy', 'wz', 'xy', 'yz'] as const;
export type Link = (typeof LINKS)[number];

// Maliyeti null olan bağlantı kopuktur: kablo yerinde durur ama router'lar onu kullanamaz.
export interface Graph {
  readonly source: Node;
  readonly costs: Readonly<Record<Link, number | null>>;
}

export const DEFAULT_COSTS: Readonly<Record<Link, number>> = { uv: 2, ux: 1, uw: 5, vx: 2, vw: 3, wx: 3, wy: 1, wz: 5, xy: 1, yz: 2 };
export const MAX_COST = 99;

export type ParseError = 'format' | 'source' | 'cost' | 'kopuk';
export type ParseResult = { readonly ok: true; readonly value: Graph } | { readonly ok: false; readonly error: ParseError };

// Girdi biçimi: kaynak=u;uv=2,ux=1,... Bütün bağlantılar yazılmalı; maliyetler 1 ile 99 arasında tam sayı.
// Kopuk bağlantının maliyeti - ya da boş yazılır, örneğin uv=-. Kopuk bağlantılar ağı bölerse girdi geçersizdir.
export function parseGraph(text: string): ParseResult {
  const match = /^\s*kaynak\s*=\s*([a-z])\s*;(.*)$/i.exec(text);
  if (!match) return { ok: false, error: 'format' };
  const source = (match[1] as string).toLowerCase();
  if (!(NODES as readonly string[]).includes(source)) return { ok: false, error: 'source' };
  const costs: Partial<Record<Link, number | null>> = {};
  for (const part of (match[2] as string).split(',')) {
    const m = /^\s*([a-z]{2})\s*=\s*(-?\d+|-|)\s*$/i.exec(part);
    if (!m) return { ok: false, error: 'format' };
    const key = (m[1] as string).toLowerCase();
    const link = (LINKS as readonly string[]).includes(key) ? (key as Link) : null;
    if (!link) return { ok: false, error: 'format' };
    if (m[2] === '-' || m[2] === '') {
      costs[link] = null;
      continue;
    }
    const cost = Number(m[2]);
    if (!Number.isInteger(cost) || cost < 1 || cost > MAX_COST) return { ok: false, error: 'cost' };
    costs[link] = cost;
  }
  if (LINKS.some((l) => costs[l] === undefined)) return { ok: false, error: 'format' };
  const graph = { source: source as Node, costs: costs as Record<Link, number | null> };
  return connected(graph) ? { ok: true, value: graph } : { ok: false, error: 'kopuk' };
}

export const formatGraph = (g: Graph): string => `kaynak=${g.source};${LINKS.map((l) => `${l}=${g.costs[l] ?? '-'}`).join(',')}`;

const ends = (l: Link): [Node, Node] => [l[0] as Node, l[1] as Node];
// Kopuk bağlantılar komşuluk sayılmaz.
export const neighbours = (g: Graph, n: Node): { node: Node; cost: number; link: Link }[] =>
  LINKS.filter((l) => l.includes(n) && g.costs[l] !== null).map((l) => {
    const [a, b] = ends(l);
    return { node: a === n ? b : a, cost: g.costs[l] as number, link: l };
  });

// Kopuk bağlantılar çıkarılınca her router'a hala bir yol var mı. Bağlantılar iki yönlü olduğu için kaynaktan bakmak yeter.
export function connected(g: Graph): boolean {
  const seen = new Set<Node>([g.source]);
  const queue: Node[] = [g.source];
  for (let n = queue.shift(); n; n = queue.shift()) {
    for (const nb of neighbours(g, n)) {
      if (seen.has(nb.node)) continue;
      seen.add(nb.node);
      queue.push(nb.node);
    }
  }
  return seen.size === NODES.length;
}

export interface Round {
  readonly chosen: Node;
  readonly distance: number;
  readonly updated: readonly Node[];
  readonly checked: readonly Link[];
  readonly D: Readonly<Record<Node, number>>;
  readonly p: Readonly<Record<Node, Node | null>>;
  readonly visited: readonly Node[];
}

export interface DijkstraResult {
  readonly initial: Omit<Round, 'chosen' | 'distance' | 'updated'>;
  readonly rounds: readonly Round[];
}

// Eşit D değerlerinde alfabetik olarak önce gelen düğüm seçilir; bu sonucu değiştirmez, sırayı belirler.
export function dijkstra(g: Graph): DijkstraResult {
  const D = Object.fromEntries(NODES.map((n) => [n, Infinity])) as Record<Node, number>;
  const p = Object.fromEntries(NODES.map((n) => [n, null])) as Record<Node, Node | null>;
  D[g.source] = 0;
  const first = neighbours(g, g.source);
  for (const nb of first) {
    D[nb.node] = nb.cost;
    p[nb.node] = g.source;
  }
  const visited: Node[] = [g.source];
  const initial = { D: { ...D }, p: { ...p }, visited: [...visited], checked: first.map((x) => x.link) };
  const rounds: Round[] = [];
  while (visited.length < NODES.length) {
    const candidates = NODES.filter((n) => !visited.includes(n));
    const chosen = candidates.reduce((best, n) => (D[n] < D[best] ? n : best));
    visited.push(chosen);
    const updated: Node[] = [];
    const checked: Link[] = [];
    for (const nb of neighbours(g, chosen)) {
      if (visited.includes(nb.node)) continue;
      checked.push(nb.link);
      if (D[chosen] + nb.cost < D[nb.node]) {
        D[nb.node] = D[chosen] + nb.cost;
        p[nb.node] = chosen;
        updated.push(nb.node);
      }
    }
    rounds.push({ chosen, distance: D[chosen], updated, checked, D: { ...D }, p: { ...p }, visited: [...visited] });
  }
  return { initial, rounds };
}

export function pathTo(p: Readonly<Record<Node, Node | null>>, target: Node): Node[] {
  const path: Node[] = [target];
  let cur = p[target];
  while (cur) {
    path.unshift(cur);
    cur = p[cur];
  }
  return path;
}

// Adımların metin anahtarları: tur-3 gibi kimlikler tur metnini kullanır.
export const DIJKSTRA_STEP_IDS = ['baslangic', 'tur', 'sabit', 'agac'] as const;

// --- Sahne: altı router, aralarında kablolar, kablo ortasında maliyet ---

const PROJECTION = { scale: 20, originX: 340, originY: 30 } as const;
const COS30 = Math.cos(Math.PI / 6);
// Ekrandaki bir noktaya düşen masa düzlemi noktası.
const fromScreen = (sx: number, sy: number): [number, number] => {
  const a = (sx - PROJECTION.originX) / (COS30 * PROJECTION.scale);
  const b = (sy - PROJECTION.originY) / (0.5 * PROJECTION.scale);
  return [(a + b) / 2, (b - a) / 2];
};

// Kurose'deki yerleşim: u solda, v ve w üstte, x ve y altta, z sağda.
const SCREEN: Readonly<Record<Node, [number, number]>> = {
  u: [92, 230],
  v: [228, 128],
  x: [228, 330],
  w: [452, 128],
  y: [452, 330],
  z: [588, 230],
};
// u ile w arasındaki bağlantı, v'nin üstünden kavis çizerek geçer; düz gitse v ile x arasındakiyle kesişirdi.
const ARC_UW: [number, number] = [180, 14];
// Router etiketlerinin yeri: kabloların gitmediği yöne, ekran pikseli olarak.
const TAG_OFFSET: Readonly<Record<Node, [number, number]>> = {
  u: [0, 40],
  v: [70, 40],
  x: [0, 40],
  w: [0, -85],
  y: [0, 40],
  z: [0, -94],
};
const NARROW_COST_SHIFT: Partial<Record<Link, { dx: number; dy: number }>> = {
  uw: { dx: 0, dy: 10 },
  uv: { dx: 7, dy: -5 },
  yz: { dx: 7, dy: -5 },
};
// Telefonda etiketler büyür; büyüyen etiket router'a ya da kabloya binmesin diye biraz daha uzağa konur.
const TAG_OFFSET_NARROW: Readonly<Record<Node, [number, number]>> = {
  u: [-22, 52],
  v: [86, 50],
  x: [0, 52],
  w: [0, -96],
  y: [0, 52],
  z: [0, -94],
};

const centre = (n: Node): [number, number] => fromScreen(...SCREEN[n]);
const routerAt = (n: Node) => {
  const [cx, cy] = centre(n);
  return { x: cx - 1.5, y: cy - 1 };
};

// Kablonun router kenarındaki ucu: merkezden öbür uca doğru, router'ın dışına çıkacak kadar.
function edgePoint(from: Node, toward: [number, number]): Vec3 {
  const [cx, cy] = centre(from);
  const dx = toward[0] - cx;
  const dy = toward[1] - cy;
  const len = Math.hypot(dx, dy) || 1;
  return [cx + (dx / len) * 2.1, cy + (dy / len) * 2.1, 0.05];
}

function linkRoute(l: Link): Vec3[] {
  const [a, b] = ends(l);
  if (l === 'uw') {
    const mid = fromScreen(...ARC_UW);
    return [edgePoint(a, mid), [mid[0], mid[1], 0], edgePoint(b, mid)];
  }
  return [edgePoint(a, centre(b)), edgePoint(b, centre(a))];
}

function midpoint(route: readonly Vec3[]): Vec3 {
  if (route.length === 3) return route[1] as Vec3;
  const [p, q] = route as [Vec3, Vec3];
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0];
}

// Kopuk bağlantı: kablo yalnızca ilk router'dan çıkar, yolun ortasına varmadan biter ve fişi yerde durur.
function cutRoute(route: readonly Vec3[]): Vec3[] {
  const start = route[0] as Vec3;
  const toward = route[1] as Vec3;
  const k = route.length === 3 ? 0.8 : 0.42;
  return [start, [start[0] + (toward[0] - start[0]) * k, start[1] + (toward[1] - start[1]) * k, 0]];
}

export const distanceText = (d: number): string => (Number.isFinite(d) ? `D=${d}` : 'D=∞');

// Kopuk bağlantının maliyeti sonsuz sayılır; etiket de bunu yazar.
const costText = (c: number | null): string => (c === null ? '∞' : String(c));

// Maliyetler değişince yalnızca maliyet etiketleri ve kopuk kablolar değişir; yerleşim sabittir.
export function dijkstraScene(g: Graph): SceneSpec {
  return {
    width: 680,
    height: 420,
    projection: PROJECTION,
    cablesUnder: true,
    devices: NODES.map((n) => ({ id: n, kind: 'router', ...routerAt(n) })),
    cables: LINKS.map((l) => {
      const [a, b] = ends(l);
      return { id: `link-${l}`, from: a, to: b, color: 'gray', route: g.costs[l] === null ? cutRoute(linkRoute(l)) : linkRoute(l) };
    }),
    packets: [],
    tags: [
      ...LINKS.map((l) => ({
        id: `maliyet-${l}`,
        anchor: midpoint(linkRoute(l)),
        name: costText(g.costs[l]),
        on: `link-${l}`,
        // Telefonda büyüyen etiket taşmasın ya da router'a değmesin diye kablo boyunca biraz kayar.
        ...(NARROW_COST_SHIFT[l] ? { narrow: NARROW_COST_SHIFT[l] } : {}),
      })),
      ...NODES.map((n) => {
        const [cx, cy] = centre(n);
        const [dx, dy] = TAG_OFFSET[n];
        const [ndx, ndy] = TAG_OFFSET_NARROW[n];
        return { id: `etiket-${n}`, anchor: [cx, cy, 0] as Vec3, dx, dy, narrow: { dx: ndx, dy: ndy }, name: n, ip: 'D=∞', for: n };
      }),
    ],
  };
}

// --- Adımlar ---

type LinkState = 'tree' | 'check' | 'idle';

function linkStates(g: Graph, p: Readonly<Record<Node, Node | null>>, visited: readonly Node[], checked: readonly Link[]) {
  const tree = new Set<Link>();
  for (const n of visited) {
    const parent = p[n];
    if (!parent) continue;
    const link = LINKS.find((l) => l.includes(n) && l.includes(parent));
    if (link) tree.add(link);
  }
  return Object.fromEntries(
    LINKS.map((l) => {
      const state: LinkState = tree.has(l) ? 'tree' : checked.includes(l) ? 'check' : 'idle';
      return [`baglanti-${l}`, { kind: 'link', cable: `link-${l}`, state }];
    }),
  );
}

const marks = (visited: readonly Node[], current: Node | null) =>
  Object.fromEntries(
    NODES.map((n) => [`isaret-${n}`, { kind: 'mark', device: n, state: n === current ? 'current' : visited.includes(n) ? 'done' : 'none' }]),
  );

const labels = (D: Readonly<Record<Node, number>>) =>
  Object.fromEntries(NODES.map((n) => [`yazi-${n}`, { kind: 'label', tag: `etiket-${n}`, ip: distanceText(D[n]) }]));

// Kurose'deki tablo: her satırda N' ve N' dışındaki düğümlerin D,p değerleri; N' kümesine giren düğümün sütunu boş kalır.
function tableRow(source: Node, step: number, visited: readonly Node[], D: Readonly<Record<Node, number>>, p: Readonly<Record<Node, Node | null>>) {
  return [
    String(step),
    visited.join(''),
    ...NODES.filter((n) => n !== source).map((n) => {
      if (visited.includes(n)) return '';
      return Number.isFinite(D[n]) ? `${D[n]},${p[n]}` : '∞';
    }),
  ];
}

export function dijkstraTimeline(g: Graph): Timeline {
  const { initial, rounds } = dijkstra(g);
  const others = NODES.filter((n) => n !== g.source);
  const header = ['#', "N'", ...others.map((n) => `D(${n}),p(${n})`)];
  const rows: string[][] = [tableRow(g.source, 0, initial.visited, initial.D, initial.p)];
  const table = () => ({ kind: 'table', json: JSON.stringify({ header, rows }) });
  const baseVars = { kind: 'vars', kaynak: g.source };

  const steps: Step[] = [
    {
      id: 'baslangic',
      patch: {
        degerler: { ...baseVars, komsular: first(initial.checked, g.source) },
        ...marks(initial.visited, null),
        ...labels(initial.D),
        ...linkStates(g, initial.p, initial.visited, initial.checked),
        tablo: table(),
      },
    },
  ];
  rounds.forEach((r, i) => {
    rows.push(tableRow(g.source, i + 1, r.visited, r.D, r.p));
    steps.push({
      id: `${r.updated.length > 0 ? 'tur' : 'sabit'}-${i + 1}`,
      duration: 1100,
      patch: {
        degerler: { ...baseVars, secilen: r.chosen, mesafe: r.distance, guncellenen: r.updated.join(', ') },
        ...marks(r.visited, r.chosen),
        ...labels(r.D),
        ...linkStates(g, r.p, r.visited, r.checked),
        tablo: table(),
      },
    });
  });
  const last = rounds[rounds.length - 1];
  if (last) {
    const target = others.reduce((far, n) => (last.D[n] > last.D[far] ? n : far));
    steps.push({
      id: 'agac',
      patch: {
        degerler: { ...baseVars, hedef: target, yol: pathTo(last.p, target).join(' → '), maliyet: last.D[target] },
        ...marks(last.visited, null),
        ...linkStates(g, last.p, last.visited, []),
      },
    });
  }
  return { initial: {} as SceneState, steps };
}

function first(links: readonly Link[], source: Node): string {
  return links.map((l) => ends(l).find((n) => n !== source)).join(', ');
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Bağlantının ilk incelendiği adımın sırası: 0 başlangıç, k ise k. tur. Kopuk bağlantı hiç incelenmez.
// Her bağlantı, iki ucundan biri ilk kez seçildiğinde bir kez incelenir; ondan önceki adımlar bağlantının maliyetinden etkilenmez.
function checkIndex(g: Graph, link: Link): number {
  if (g.costs[link] === null) return Infinity;
  const { initial, rounds } = dijkstra(g);
  if (initial.checked.includes(link)) return 0;
  const k = rounds.findIndex((r) => r.checked.includes(link));
  return k < 0 ? Infinity : k + 1;
}

// Bağlantı değişince oynatıcı, bağlantının eski ya da yeni grafikte ilk incelendiği adımdan başlar; daha önceki adımlar aynıdır.
function linkEdit(g: Graph, link: Link, cost: number | null, label: InputEdit['label']): InputEdit | null {
  const next: Graph = { ...g, costs: { ...g.costs, [link]: cost } };
  if (!connected(next)) return null;
  const at = Math.min(checkIndex(g, link), checkIndex(next, link));
  const ids = dijkstraTimeline(next).steps.map((s) => s.id);
  return { label, input: formatGraph(next), focus: ids[Number.isFinite(at) ? at : 0] ?? 'baslangic' };
}

// Router'a tıklanınca o router kaynak olur; bağlantıya tıklanınca maliyeti bir azalır ya da artar, bağlantı kopar ya da geri takılır.
// Ağı ikiye bölen kopma önerilmez. Parçalar sahnedeki kimliklerdir: u gibi router'lar, link-uv gibi kablolar.
export function dijkstraEdits(input: string, part: string): InputEdit[] {
  const parsed = parseGraph(input);
  if (!parsed.ok) return [];
  const g = parsed.value;
  if ((NODES as readonly string[]).includes(part)) {
    const node = part as Node;
    return node === g.source ? [] : [{ label: { key: 'kaynak', vars: { n: node } }, input: formatGraph({ ...g, source: node }), focus: 'baslangic' }];
  }
  const key = /^link-([a-z]{2})$/.exec(part)?.[1] ?? '';
  if (!(LINKS as readonly string[]).includes(key)) return [];
  const link = key as Link;
  const cost = g.costs[link];
  const edits =
    cost === null
      ? [linkEdit(g, link, DEFAULT_COSTS[link], { key: 'tak', vars: { yeni: DEFAULT_COSTS[link] } })]
      : [
          cost > 1 ? linkEdit(g, link, cost - 1, { key: 'maliyet', vars: { yeni: cost - 1 } }) : null,
          cost < MAX_COST ? linkEdit(g, link, cost + 1, { key: 'maliyet', vars: { yeni: cost + 1 } }) : null,
          linkEdit(g, link, null, { key: 'kopar' }),
        ];
  return edits.filter((e): e is InputEdit => e !== null);
}
