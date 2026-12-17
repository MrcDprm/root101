import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import { fitText, type MemCell, type MemFrame, type MemTopicDef, type Txt } from './bellek.ts';

// Sayfalama: mantıksal bellek eşit boyda sayfalara, fiziksel bellek aynı boyda çerçevelere bölünür. Adresin üst bitleri
// sayfa numarası, alt bitleri sayfa içindeki ofsettir. MMU sayfa numarasıyla sayfa tablosundan çerçeveyi bulur ve
// ofseti olduğu gibi ekler. Sayfa numarası tablo boyunu aşarsa tuzak olur. Sürecin son sayfasının kullanılmayan kısmı
// iç parçalanmadır; bu kısma düşen adres tuzağa düşmez.

// Mantıksal adres 12 bit, fiziksel adres 13 bit.
export const LOGICAL_BITS = 12;
export const PHYSICAL_BITS = 13;
export const LOGICAL = 2 ** LOGICAL_BITS;
export const PHYSICAL = 2 ** PHYSICAL_BITS;
// Süreç 2500 bayt.
export const PROCESS = 2500;
export const SIZES = ['1024', '2048'] as const;
export type Size = (typeof SIZES)[number];
export const VIEWS = ['onluk', 'ikili'] as const;
export type View = (typeof VIEWS)[number];
export type Params = { readonly boyut: Size; readonly gosterim: View };
export const ALL_PARAMS: readonly Params[] = SIZES.flatMap((boyut) => VIEWS.map((gosterim) => ({ boyut, gosterim })));
// Sayfa tabloları: sayfa numarasının sırasıyla çerçeveler.
export const TABLES: Readonly<Record<Size, readonly number[]>> = { '1024': [5, 2, 7], '2048': [3, 0] };
export const ACCESSES = [300, 1100, 2400, 3200] as const;

export const bitsOf = (n: number) => Math.log2(n);
export const binary = (x: number, bits: number) => x.toString(2).padStart(bits, '0');

export interface Translation {
  readonly a: number;
  readonly page: number;
  readonly offset: number;
  // Tablo boyunu aşan sayfada çerçeve ve fiziksel adres yoktur.
  readonly frame: number | null;
  readonly physical: number | null;
  // Adres sayfanın içinde ama sürecin sonundan sonra mı: iç parçalanma alanı.
  readonly waste: boolean;
}
export function translate(a: number, size: number, table: readonly number[]): Translation {
  const page = Math.floor(a / size);
  const offset = a % size;
  const frame = page < table.length ? table[page]! : null;
  return { a, page, offset, frame, physical: frame === null ? null : frame * size + offset, waste: frame !== null && a >= PROCESS };
}
export const simulate = (p: Params) => ACCESSES.map((a) => translate(a, Number(p.boyut), TABLES[p.boyut]));
export const internal = (size: number) => Math.ceil(PROCESS / size) * size - PROCESS;

const P = (boyut: Size, gosterim: View): Params => ({ boyut, gosterim });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('1024', 'onluk') },
  { id: 's1024', show: 'calisma', p: P('1024', 'onluk') },
  { id: 'ikili', show: 'calisma', p: P('1024', 'ikili') },
  { id: 's2048', show: 'calisma', p: P('2048', 'onluk') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const size = Number(p.boyut);
  const table = TABLES[p.boyut];
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [
        part('hazir', { n: PROCESS, s: size, k: table.length, map: table.map((f, i) => `${i}→${f}`).join('|') }),
        part(`hazir-${p.gosterim}`, { pb: LOGICAL_BITS - bitsOf(size), ob: bitsOf(size) }),
      ],
    };
  const rs = simulate(p);
  const body = [part('sonuc', { list: rs.filter((x) => x.frame !== null && !x.waste).map((x) => `${x.a}→${x.physical}`).join('|') })];
  for (const x of rs) {
    if (x.frame === null) body.push(part('sonuc-tuzak', { a: x.a, p: x.page, k: table.length }));
    else if (x.waste) body.push(part('sonuc-ic', { a: x.a, p: x.page, f: x.physical!, n: PROCESS }));
  }
  if (p.gosterim === 'ikili') body.push(part('sonuc-ikili', { ob: bitsOf(size) }));
  body.push(part('sonuc-parca', { w: internal(size) }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const size = Number(p.boyut);
  const table = TABLES[p.boyut];
  const ob = bitsOf(size);
  const bin = p.gosterim === 'ikili';
  const rs = simulate(p);
  const k = shownTicks(stage.show, rs.length, q);
  const cur = k > 0 ? rs[k - 1]! : null;
  const done = stage.show === 'calisma' && k === rs.length;
  const shown = rs.slice(0, k);
  const mark = (x: Translation): MemCell['mark'] => (x.frame === null ? 'trap' : x.waste ? 'miss' : 'ok');

  // Mantıksal alan: sürecin sayfaları, son sayfanın kullanılmayan kısmı ve tablonun dışında kalan adresler.
  const pages = table.length;
  const logical: MemCell[] = [];
  for (let i = 0; i < pages; i++) {
    const used = Math.min(size, PROCESS - i * size);
    const here = cur !== null && cur.page === i;
    logical.push({ w: used, text: fitText([`p${i}`], used, LOGICAL), owner: i + 1, mark: here && !cur.waste ? 'ok' : null });
    if (used < size) logical.push({ w: size - used, text: fitText([`${size - used}`], size - used, LOGICAL), owner: null, mark: here && cur.waste ? 'miss' : 'gone' });
  }
  if (pages * size < LOGICAL) logical.push({ w: LOGICAL - pages * size, text: { key: 'sayfa.yok' }, owner: null, mark: cur?.frame === null ? 'trap' : null });

  // Fiziksel bellek: çerçeveler; sürece ait olmayanlar başka süreçlerin, gri.
  const physical: MemCell[] = Array.from({ length: PHYSICAL / size }, (_, f) => {
    const page = table.indexOf(f);
    const here = cur !== null && cur.frame === f;
    return { w: size, text: page < 0 ? `f${f}` : `f${f} p${page}`, owner: page < 0 ? 0 : page + 1, mark: here ? (cur.waste ? 'miss' : 'ok') : null };
  });

  const show = (x: number, bits: number) => (bin ? binary(x, bits) : String(x));
  const note: Txt | null =
    cur === null
      ? null
      : cur.frame === null
        ? { key: 'sayfa.notTuzak', vars: { p: cur.page, k: pages } }
        : bin
          ? { key: 'sayfa.notIkili', vars: { f: binary(cur.frame, PHYSICAL_BITS - ob), d: binary(cur.offset, ob) } }
          : { key: 'sayfa.notOnluk', vars: { f: cur.frame, s: size, d: cur.offset, x: cur.physical! } };
  const event: Txt | null =
    cur === null
      ? null
      : cur.frame === null
        ? { key: 'sayfa.evTuzak', vars: { a: cur.a, p: cur.page } }
        : cur.waste
          ? { key: 'sayfa.evIc', vars: { a: cur.a, x: cur.physical!, n: PROCESS } }
          : { key: 'sayfa.evOk', vars: { a: cur.a, p: cur.page, d: cur.offset, f: cur.frame, x: cur.physical! } };
  const summary: Txt | null = !done ? null : rs.some((x) => x.frame === null) ? { key: 'sayfa.bittiTuzak' } : { key: 'sayfa.bittiIc' };
  return {
    owners: ['os', ...table.map((_, i) => `p${i}`)],
    addr: {
      title: { key: 'sayfa.baslik' },
      op: cur ? { key: 'sayfa.adres', vars: { a: show(cur.a, LOGICAL_BITS) } } : null,
      fields: cur
        ? [
            { name: { key: 'sayfa.sayfa' }, value: show(cur.page, LOGICAL_BITS - ob), tone: 0 },
            { name: { key: 'sayfa.ofset' }, value: show(cur.offset, ob), tone: 1 },
          ]
        : [],
      result: cur === null ? null : cur.frame === null ? { key: 'sayfa.tuzak' } : { key: 'sayfa.fiziksel', vars: { x: show(cur.physical!, PHYSICAL_BITS) } },
      mark: cur === null ? null : mark(cur),
    },
    mmu: {
      title: { key: 'sayfa.tablo' },
      cols: [{ key: 'sayfa.sayfa' }, { key: 'sayfa.cerceve' }],
      rows: table.map((f, i) => [show(i, LOGICAL_BITS - ob), show(f, PHYSICAL_BITS - ob)]),
      hit: cur === null || cur.frame === null ? null : cur.page,
      mark: cur === null ? null : cur.frame === null ? 'trap' : 'ok',
      note,
    },
    memory: {
      title: { key: 'sayfa.bellek', vars: { s: size } },
      rows: [
        { label: { key: 'sayfa.mantiksal' }, cells: logical },
        { label: { key: 'sayfa.fizikselSatir' }, cells: physical },
      ],
    },
    trace: {
      slots: ACCESSES.length,
      items: shown.map((x) => ({ text: x.frame === null ? `${x.a}→✕` : `${x.a}→${x.physical}`, mark: mark(x) })),
      stats: k === 0 ? [] : [{ key: 'sayfa.sayac', vars: { k: pages, w: internal(size) } }],
    },
    time: k,
    event,
    summary,
    done,
  };
}

export function cellOf(p: Params): Said {
  // Son erişimin, 3200'ün sonucu ve iç parçalanma.
  const last = simulate(p).at(-1)!;
  const w = internal(Number(p.boyut));
  return last.frame === null ? { key: 'tuzak', vars: { w } } : { key: 'ic', vars: { p: last.physical!, w } };
}

export const sayfalamaDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'boyut', options: SIZES },
    { key: 'gosterim', options: VIEWS },
  ],
  cell: cellOf,
};
