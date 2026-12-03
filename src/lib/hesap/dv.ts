import type { StatePatch, Timeline } from '@root101/cekirdek';
import type { SceneSpec, Vec3 } from '@root101/cizim';
import type { InputEdit } from './duzenleme.ts';

// Distance vector: her router yalnızca komşularına olan maliyeti bilir. Her turda komşularının uzaklık
// vektörlerini alır ve Bellman-Ford denklemiyle kendi vektörünü yeniden hesaplar:
//   Dx(d) = min over v { c(x,v) + Dv(d) }
// Ağ Kurose ve Ross 5.2.2'deki üç router'lı örnektir. Vektörler oturduktan sonra x ile y arasındaki
// maliyet değişir; artış büyükse router'lar birbirinin eski bilgisine güvenip sonsuza kadar sayar.
// Turlar eş zamanlıdır: her router aynı turda komşularının bir önceki turdaki vektörünü kullanır.

export const DV_NODES = ['x', 'y', 'z'] as const;
export type DvNode = (typeof DV_NODES)[number];
export const DV_LINKS = ['xy', 'yz', 'xz'] as const;
export type DvLink = (typeof DV_LINKS)[number];

export interface DvInput {
  readonly costs: Readonly<Record<DvLink, number>>;
  // Vektörler oturduktan sonra x ile y arasındaki bağlantının yeni maliyeti.
  readonly next: number;
}

export const MAX_COST = 99;
// Değişiklikten sonra en fazla bu kadar tur tek tek gösterilir; uzun sürerse son adım sonucu özetler.
export const SHOWN_ROUNDS = 3;

export type DvError = 'format' | 'maliyet' | 'ayni';
export type Parsed = { readonly ok: true; readonly value: DvInput } | { readonly ok: false; readonly error: DvError };

export const formatDvInput = (i: DvInput): string => `${DV_LINKS.map((l) => `${l}=${i.costs[l]}`).join(';')};yeni=${i.next}`;

export function parseDvInput(text: string): Parsed {
  const values: Record<string, number> = {};
  for (const part of text.split(';')) {
    const m = /^\s*(xy|yz|xz|yeni)\s*=\s*(-?\d+)\s*$/.exec(part);
    if (!m) return { ok: false, error: 'format' };
    values[m[1] as string] = Number(m[2]);
  }
  const keys = [...DV_LINKS, 'yeni'];
  if (keys.some((k) => values[k] === undefined)) return { ok: false, error: 'format' };
  if (keys.some((k) => (values[k] as number) < 1 || (values[k] as number) > MAX_COST)) return { ok: false, error: 'maliyet' };
  // Değişiklikten sonraki maliyet eskisiyle aynıysa ortada değişiklik yoktur; değişim adımı anlamsız olurdu.
  if (values.yeni === values.xy) return { ok: false, error: 'ayni' };
  return { ok: true, value: { costs: { xy: values.xy as number, yz: values.yz as number, xz: values.xz as number }, next: values.yeni as number } };
}

// Sahneden değiştirme, karar kaydı 002: bağlantıya tıklanınca maliyeti bir azalır ya da artar.
// x ile y arasındaki bağlantının iki maliyeti var: değişiklikten önceki ve sonraki. Değişim adımından sonra kablonun üstünde
// sonraki maliyet yazdığı için düğmeler hangisini değiştirdiğini açıkça söyler. Sonraki maliyeti değiştirince oynatıcı
// değişimin olduğu adımdan başlar. İki maliyeti eşitleyen seçenek önerilmez, öyle bir girdi geçersizdir.
export function dvEdits(input: string, part: string): InputEdit[] {
  const parsed = parseDvInput(input);
  if (!parsed.ok) return [];
  const i = parsed.value;
  const link = DV_LINKS.find((l) => part === `link-${l}`);
  if (!link) return [];
  const inRange = (c: number) => c >= 1 && c <= MAX_COST;
  const edits: InputEdit[] = [i.costs[link] - 1, i.costs[link] + 1].filter((c) => inRange(c) && (link !== 'xy' || c !== i.next)).map((c) => ({
    label: { key: link === 'xy' ? 'onceki' : 'maliyet', vars: { yeni: c } },
    input: formatDvInput({ ...i, costs: { ...i.costs, [link]: c } }),
    focus: 'baslangic',
  }));
  if (link !== 'xy') return edits;
  return [
    ...edits,
    ...[i.next - 1, i.next + 1].filter((c) => inRange(c) && c !== i.costs.xy).map((c) => ({
      label: { key: 'sonraki', vars: { yeni: c } },
      input: formatDvInput({ ...i, next: c }),
      focus: 'degisim',
    })),
  ];
}

type Costs = Readonly<Record<DvLink, number>>;
type Vectors = Record<DvNode, Record<DvNode, { cost: number; via: DvNode }>>;

const linkOf = (a: DvNode, b: DvNode): DvLink => DV_LINKS.find((l) => l.includes(a) && l.includes(b)) as DvLink;
const neighboursOf = (n: DvNode) => DV_NODES.filter((m) => m !== n);

// Başlangıçta her router kendine 0, komşularına bağlantı maliyetiyle ulaşır.
export function initialVectors(costs: Costs): Vectors {
  return Object.fromEntries(
    DV_NODES.map((n) => [n, Object.fromEntries(DV_NODES.map((d) => [d, { cost: n === d ? 0 : costs[linkOf(n, d)], via: d }]))]),
  ) as Vectors;
}

export interface DvRound {
  readonly vectors: Vectors;
  // Bu turda değişen girdiler, örneğin x'in z'ye uzaklığı.
  readonly changed: readonly { readonly node: DvNode; readonly dest: DvNode; readonly terms: string }[];
}

// Bir tur: her router komşularının önceki vektörlerine bağlantı maliyetini ekler, en küçüğünü seçer.
export function dvRound(costs: Costs, prev: Vectors): DvRound {
  const vectors = {} as Vectors;
  const changed: DvRound['changed'][number][] = [];
  for (const n of DV_NODES) {
    vectors[n] = {} as Vectors[DvNode];
    for (const d of DV_NODES) {
      if (d === n) {
        vectors[n][d] = { cost: 0, via: n };
        continue;
      }
      // Eşitlikte önceki sonraki durak korunur, yoksa alfabetik olarak önce gelen komşu seçilir.
      const options = neighboursOf(n).map((v) => ({ via: v, cost: costs[linkOf(n, v)] + prev[v][d].cost }));
      const keep = options.find((o) => o.via === prev[n][d].via);
      const best = options.reduce((b, o) => (o.cost < b.cost || (o.cost === b.cost && o === keep) ? o : b));
      vectors[n][d] = { cost: best.cost, via: best.via };
      if (best.cost !== prev[n][d].cost) {
        const terms = options.map((o) => `${costs[linkOf(n, o.via)]} + ${prev[o.via][d].cost}`).join(', ');
        changed.push({ node: n, dest: d, terms: `D${n}(${d}) = min{${terms}} = ${best.cost}` });
      }
    }
  }
  return { vectors, changed };
}

// Vektörler değişmeyene kadar turlar; 200 tur bir güvenlik sınırıdır, girdi sınırlarıyla hiç ulaşılmaz.
export function untilStable(costs: Costs, start: Vectors): DvRound[] {
  const rounds: DvRound[] = [];
  let cur = start;
  for (let k = 0; k < 200; k++) {
    const r = dvRound(costs, cur);
    if (r.changed.length === 0) break;
    rounds.push(r);
    cur = r.vectors;
  }
  return rounds;
}

export const DV_STEP_IDS = ['baslangic', 'tur', 'yakinsadi', 'degisim', 'son', 'kotu-haber'] as const;

// --- Sahne: üç router üçgen biçiminde, kabloların ortasında maliyet, router'ların yanında vektör ---

const PROJECTION = { scale: 20, originX: 290, originY: 20 } as const;
const COS30 = Math.cos(Math.PI / 6);
const fromScreen = (sx: number, sy: number): [number, number] => {
  const a = (sx - PROJECTION.originX) / (COS30 * PROJECTION.scale);
  const b = (sy - PROJECTION.originY) / (0.5 * PROJECTION.scale);
  return [(a + b) / 2, (b - a) / 2];
};
const SCREEN: Readonly<Record<DvNode, [number, number]>> = { y: [290, 120], x: [110, 300], z: [470, 300] };
const TAG_OFFSET: Readonly<Record<DvNode, [number, number]>> = { y: [0, -88], x: [0, 44], z: [0, 44] };
const TAG_OFFSET_NARROW: Readonly<Record<DvNode, [number, number]>> = { y: [0, -96], x: [10, 56], z: [-10, 56] };
const centre = (n: DvNode): [number, number] => fromScreen(...SCREEN[n]);

function edgePoint(from: DvNode, toward: DvNode): Vec3 {
  const [cx, cy] = centre(from);
  const [tx, ty] = centre(toward);
  const len = Math.hypot(tx - cx, ty - cy) || 1;
  return [cx + ((tx - cx) / len) * 2.1, cy + ((ty - cy) / len) * 2.1, 0.05];
}

const ends = (l: DvLink): [DvNode, DvNode] => [l[0] as DvNode, l[1] as DvNode];
const route = (l: DvLink): Vec3[] => {
  const [a, b] = ends(l);
  return [edgePoint(a, b), edgePoint(b, a)];
};
const middle = (l: DvLink): Vec3 => {
  const [p, q] = route(l) as [Vec3, Vec3];
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0];
};

export const vectorText = (v: Vectors[DvNode]): string => DV_NODES.map((d) => `${d}:${v[d].cost}`).join(' ');

export function dvScene(i: DvInput): SceneSpec {
  const start = initialVectors(i.costs);
  return {
    width: 580,
    height: 400,
    projection: PROJECTION,
    cablesUnder: true,
    devices: DV_NODES.map((n) => {
      const [cx, cy] = centre(n);
      return { id: n, kind: 'router', x: cx - 1.5, y: cy - 1 };
    }),
    cables: DV_LINKS.map((l) => {
      const [a, b] = ends(l);
      return { id: `link-${l}`, from: a, to: b, color: 'gray', route: route(l) };
    }),
    packets: [],
    tags: [
      ...DV_LINKS.map((l) => ({ id: `maliyet-${l}`, anchor: middle(l), name: String(i.costs[l]), on: `link-${l}` })),
      ...DV_NODES.map((n) => {
        const [cx, cy] = centre(n);
        const [dx, dy] = TAG_OFFSET[n];
        const [ndx, ndy] = TAG_OFFSET_NARROW[n];
        return { id: `vektor-${n}`, anchor: [cx, cy, 0] as Vec3, dx, dy, narrow: { dx: ndx, dy: ndy }, name: n, ip: vectorText(start[n]), for: n };
      }),
    ],
  };
}

// --- Adımlar ---

const tableRows = (v: Vectors) => DV_NODES.map((n) => [n, ...DV_NODES.map((d) => (d === n ? '0' : `${v[n][d].cost},${v[n][d].via}`))]);

export function dvTimeline(i: DvInput): Timeline {
  const start = initialVectors(i.costs);
  const first = untilStable(i.costs, start);
  const settled = first.at(-1)?.vectors ?? start;
  const after: Costs = { ...i.costs, xy: i.next };
  const second = untilStable(after, settled);
  const final = second.at(-1)?.vectors ?? settled;

  const table = (v: Vectors) => ({ kind: 'table', json: JSON.stringify({ header: ['#', 'x', 'y', 'z'], rows: tableRows(v) }) });
  const labels = (v: Vectors) => Object.fromEntries(DV_NODES.map((n) => [`yazi-${n}`, { kind: 'label', tag: `vektor-${n}`, ip: vectorText(v[n]) }]));
  const marks = (changed: DvRound['changed']) =>
    Object.fromEntries(DV_NODES.map((n) => [`isaret-${n}`, { kind: 'mark', device: n, state: changed.some((c) => c.node === n) ? 'current' : 'done' }]));
  const links = (state: (l: DvLink) => string) => Object.fromEntries(DV_LINKS.map((l) => [`baglanti-${l}`, { kind: 'link', cable: `link-${l}`, state: state(l) }]));
  // Oturan yollarda kullanılan bağlantılar mavi, kullanılmayanlar gri.
  const used = (v: Vectors) => (l: DvLink) => (DV_NODES.some((n) => DV_NODES.some((d) => d !== n && linkOf(n, v[n][d].via) === l)) ? 'tree' : 'idle');
  const vectorVars = (v: Vectors) => Object.fromEntries(DV_NODES.map((n) => [`v${n}`, vectorText(v[n])]));

  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'baslangic',
      patch: {
        ...labels(start),
        ...marks([]),
        ...links(() => 'idle'),
        tablo: table(start),
        degerler: {
          kind: 'vars',
          ...vectorVars(start),
          tur: 0,
          degisen: '',
          ornek: '',
          eski: i.costs.xy,
          yeni: i.next,
          toplam: second.length,
          dyx: settled.y.x.cost,
          dzx: settled.z.x.cost,
          sonyx: final.y.x.cost,
          sonyvia: final.y.x.via,
        },
      },
    },
  ];
  // Adım kimlikleri tekrar etmesin diye değişiklikten sonraki turlar numarayı sürdürür; metindeki tur sayısı yine 1'den başlar.
  const roundStep = (r: DvRound, k: number, costs: Costs, offset = 0) => ({
    id: `tur-${offset + k}`,
    duration: 1100,
    patch: {
      ...labels(r.vectors),
      ...marks(r.changed),
      ...links(() => 'check'),
      tablo: table(r.vectors),
      'maliyet-yazi-xy': { kind: 'label', tag: 'maliyet-xy', name: String(costs.xy) },
      formul: { kind: 'formula', text: r.changed.map((c) => c.terms).join('\n') },
      degerler: {
        ...vectorVars(r.vectors),
        tur: k,
        degisen: r.changed.map((c) => `${c.node}→${c.dest}`).join(', '),
        ornek: r.changed[0]?.terms ?? '',
      },
    },
  });
  first.forEach((r, k) => steps.push(roundStep(r, k + 1, i.costs)));
  steps.push({ id: 'yakinsadi', patch: { ...marks([]), ...links(used(settled)), degerler: { ...vectorVars(settled), tur: first.length } } });
  steps.push({
    id: 'degisim',
    duration: 900,
    patch: {
      'maliyet-yazi-xy': { kind: 'label', tag: 'maliyet-xy', name: String(i.next) },
      ...links((l) => (l === 'xy' ? 'check' : 'idle')),
    },
  });
  second.slice(0, SHOWN_ROUNDS).forEach((r, k) => steps.push(roundStep(r, k + 1, after, first.length)));
  steps.push({
    // Değişiklik birkaç turda oturduysa kısa bir özet, uzun sürdüyse sonsuza kadar sayma anlatılır.
    id: second.length > SHOWN_ROUNDS ? 'kotu-haber' : 'son',
    patch: {
      ...labels(final),
      ...marks([]),
      ...links(used(final)),
      tablo: table(final),
      degerler: { ...vectorVars(final), tur: second.length },
    },
  });
  return { initial: {}, steps };
}
