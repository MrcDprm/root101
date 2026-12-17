import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import { fitText, type MemCell, type MemFrame, type MemTopicDef, type Txt } from './bellek.ts';

// Bitişik bellek: her süreç bellekte tek parça bir yer ister. Boş alanlar, yani boşluklar, bir listede tutulur. İlk
// yeten yöntem listede yetecek ilk boşluğu, en iyi yeten yetenlerin en küçüğünü, en kötü yeten en büyüğünü seçer. Eşit
// boşluklardan adresi küçük olan seçilir. Toplam boş alan yetse de tek bir boşluk yetmezse istek sığmaz; buna dış
// parçalanma denir. Sıkıştırma açıksa sığmayan istekte bloklar belleğin başına kaydırılır ve boşluklar birleşir.

export const MEMORY = 600;
export interface Block {
  readonly name: string;
  readonly start: number;
  readonly size: number;
}
// Başta işletim sistemi ve üç süreç var; aralarında üç boşluk kalmış. Birimler KB.
export const INITIAL: readonly Block[] = [
  { name: 'os', start: 0, size: 100 },
  { name: 'A', start: 100, size: 100 },
  { name: 'B', start: 350, size: 50 },
  { name: 'C', start: 450, size: 50 },
];
export const REQUESTS: readonly { readonly name: string; readonly size: number }[] = [
  { name: 'D', size: 90 },
  { name: 'E', size: 40 },
  { name: 'F', size: 120 },
  { name: 'G', size: 40 },
];
export const METHODS = ['ilk', 'en-iyi', 'en-kotu'] as const;
export type Method = (typeof METHODS)[number];
export const COMPACTS = ['yok', 'var'] as const;
export type Compact = (typeof COMPACTS)[number];
export type Params = { readonly yontem: Method; readonly sikistirma: Compact };
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((yontem) => COMPACTS.map((sikistirma) => ({ yontem, sikistirma })));

export interface Hole {
  readonly start: number;
  readonly size: number;
}
// Bloklardan boşluk listesi: adres sırasıyla.
export function holesOf(blocks: readonly Block[]): Hole[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start);
  const out: Hole[] = [];
  let at = 0;
  for (const b of sorted) {
    if (b.start > at) out.push({ start: at, size: b.start - at });
    at = b.start + b.size;
  }
  if (at < MEMORY) out.push({ start: at, size: MEMORY - at });
  return out;
}
export function choose(holes: readonly Hole[], size: number, m: Method): number | null {
  const fit = holes.map((h, i) => ({ h, i })).filter((x) => x.h.size >= size);
  if (fit.length === 0) return null;
  if (m === 'ilk') return fit[0]!.i;
  const by = m === 'en-iyi' ? (a: Hole, b: Hole) => a.size - b.size : (a: Hole, b: Hole) => b.size - a.size;
  return [...fit].sort((a, b) => by(a.h, b.h) || a.h.start - b.h.start)[0]!.i;
}

export interface Step {
  readonly req: { readonly name: string; readonly size: number };
  // İsteğe bakıldığı andaki boşluklar ve seçilen boşluk.
  readonly holes: readonly Hole[];
  readonly chosen: number | null;
  // Sıkıştırmada taşınan KB; sıkıştırma olmadıysa 0.
  readonly moved: number;
  readonly start: number | null;
  readonly blocks: readonly Block[];
}
export function simulate(p: Params): Step[] {
  let blocks: Block[] = [...INITIAL];
  const out: Step[] = [];
  for (const req of REQUESTS) {
    let holes = holesOf(blocks);
    let chosen = choose(holes, req.size, p.yontem);
    let moved = 0;
    if (chosen === null && p.sikistirma === 'var' && holes.reduce((s, h) => s + h.size, 0) >= req.size) {
      // Sıkıştırma: bloklar adres sırasıyla belleğin başına kayar, boşluklar sonda birleşir.
      let at = 0;
      blocks = [...blocks]
        .sort((a, b) => a.start - b.start)
        .map((b) => {
          const nb = { ...b, start: at };
          if (nb.start !== b.start) moved += b.size;
          at += b.size;
          return nb;
        });
      holes = holesOf(blocks);
      chosen = choose(holes, req.size, p.yontem);
    }
    const start = chosen === null ? null : holes[chosen]!.start;
    if (start !== null) blocks = [...blocks, { name: req.name, start, size: req.size }];
    out.push({ req, holes, chosen, moved, start, blocks });
  }
  return out;
}

export function summary(p: Params) {
  const s = simulate(p);
  const holes = holesOf(s.at(-1)!.blocks);
  return {
    placed: s.filter((x) => x.start !== null).map((x) => `${x.req.name} ${x.start}`),
    failed: s.filter((x) => x.start === null).map((x) => x.req.name),
    free: holes.reduce((a, h) => a + h.size, 0),
    largest: Math.max(0, ...holes.map((h) => h.size)),
    moved: s.reduce((a, x) => a + x.moved, 0),
    // Sığmayan isteğin geldiği anda toplam boş alan.
    freeAtFail: s.filter((x) => x.start === null).map((x) => x.holes.reduce((a, h) => a + h.size, 0)),
  };
}

const P = (yontem: Method, sikistirma: Compact): Params => ({ yontem, sikistirma });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ilk', 'yok') },
  { id: 'ilk', show: 'calisma', p: P('ilk', 'yok') },
  { id: 'eniyi', show: 'calisma', p: P('en-iyi', 'yok') },
  { id: 'enkotu', show: 'calisma', p: P('en-kotu', 'yok') },
  { id: 'sikistirma', show: 'calisma', p: P('ilk', 'var') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [
        part('hazir', { list: holesOf(INITIAL).map((h) => `${h.size} KB`).join('|'), r: REQUESTS.map((r) => `${r.name} ${r.size} KB`).join('|') }),
        part(`hazir-${p.yontem}`),
        part(`hazir-${p.sikistirma}`),
      ],
    };
  const x = summary(p);
  const body = [part('sonuc', { list: x.placed.join('|') })];
  if (x.failed.length > 0) body.push(part('sonuc-sigmadi', { n: x.failed.join('|'), f: x.freeAtFail[0]! }));
  if (x.moved > 0) body.push(part('sonuc-tasindi', { m: x.moved }));
  body.push(part('sonuc-bos', { f: x.free, l: x.largest }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Sahipler: işletim sistemi ve eski süreçler gri, yeni istekler kendi renklerinde.
const ownerOf = (name: string) => {
  const k = REQUESTS.findIndex((r) => r.name === name);
  return k < 0 ? 0 : k + 1;
};
const blockText = (b: Block): Txt => (b.name === 'os' ? { key: 'os' } : fitText([`${b.name} ${b.size}`, b.name], b.size, MEMORY));
const rowOf = (blocks: readonly Block[], mark: (b: Block) => MemCell['mark']): MemCell[] => {
  const cells: (MemCell & { at: number })[] = [
    ...blocks.map((b) => ({ at: b.start, w: b.size, text: blockText(b), owner: ownerOf(b.name), mark: mark(b) })),
    ...holesOf(blocks).map((h) => ({ at: h.start, w: h.size, text: fitText([`${h.size}`], h.size, MEMORY), owner: null, mark: null })),
  ];
  return cells.sort((a, b) => a.at - b.at).map(({ w, text, owner, mark: m }) => ({ w, text, owner, mark: m }));
};

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const blocks = cur ? cur.blocks : INITIAL;
  const holes = cur ? cur.holes : holesOf(INITIAL);
  const shown = s.slice(0, k);
  const free = holesOf(blocks);
  const note: Txt | null =
    cur === null
      ? null
      : cur.chosen === null
        ? { key: 'bitisik.notYok' }
        : cur.moved > 0
          ? { key: 'bitisik.notTasindi', vars: { m: cur.moved } }
          : { key: 'bitisik.notSecildi', vars: { s: holes[cur.chosen]!.size, k: holes[cur.chosen]!.size - cur.req.size } };
  const event: Txt | null =
    cur === null
      ? null
      : cur.start === null
        ? { key: 'bitisik.evSigmadi', vars: { n: cur.req.name, s: cur.req.size, f: cur.holes.reduce((a, h) => a + h.size, 0) } }
        : cur.moved > 0
          ? { key: 'bitisik.evTasindi', vars: { n: cur.req.name, m: cur.moved, a: cur.start } }
          : { key: 'bitisik.evYerlesti', vars: { n: cur.req.name, a: cur.start } };
  const x = summary(p);
  const summaryText: Txt | null = !done ? null : x.failed.length > 0 ? { key: 'bitisik.bittiSigmadi', vars: { n: x.failed.length, f: x.free } } : { key: 'bitisik.bittiHepsi', vars: { f: x.free } };
  return {
    owners: ['os', ...REQUESTS.map((r) => r.name)],
    addr: {
      title: { key: 'bitisik.istek' },
      op: { key: `bitisik.y.${p.yontem}` },
      fields: cur
        ? [
            { name: { key: 'bitisik.surec' }, value: cur.req.name, tone: 0 },
            { name: { key: 'bitisik.boyut' }, value: `${cur.req.size} KB`, tone: 2 },
          ]
        : [],
      result: cur === null ? null : cur.start === null ? { key: 'bitisik.sigmadi' } : { key: 'bitisik.yer', vars: { a: cur.start } },
      mark: cur === null ? null : cur.start === null ? 'trap' : 'ok',
    },
    mmu: {
      title: { key: 'bitisik.liste' },
      cols: [{ key: 'bitisik.baslangic' }, { key: 'bitisik.boyutKb' }],
      rows: holes.map((h) => [String(h.start), String(h.size)]),
      hit: cur?.chosen ?? null,
      mark: cur === null ? null : cur.chosen === null ? 'trap' : 'ok',
      note,
    },
    memory: {
      title: { key: 'bitisik.bellek' },
      rows: [
        { label: { key: 'bitisik.basta' }, cells: rowOf(INITIAL, () => null) },
        { label: { key: 'bitisik.simdi' }, cells: rowOf(blocks, (b) => (cur && b.name === cur.req.name ? 'new' : null)) },
      ],
    },
    trace: {
      slots: REQUESTS.length,
      items: shown.map((y) => ({ text: y.start === null ? `${y.req.name} ✕` : `${y.req.name} ${y.start}`, mark: y.start === null ? 'trap' : 'ok' })),
      stats: k === 0 ? [] : [{ key: 'bitisik.sayac', vars: { f: free.reduce((a, h) => a + h.size, 0), l: Math.max(0, ...free.map((h) => h.size)), n: free.length } }],
    },
    time: k,
    event,
    summary: summaryText,
    done,
  };
}

export function cellOf(p: Params): Said {
  const x = summary(p);
  if (x.failed.length > 0) return { key: 'sigmadi', vars: { n: x.failed.join(', ') } };
  return { key: 'hepsi', vars: { m: x.moved } };
}

export const bitisikDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yontem', options: METHODS },
    { key: 'sikistirma', options: COMPACTS },
  ],
  cell: cellOf,
};
