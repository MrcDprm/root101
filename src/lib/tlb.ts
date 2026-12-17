import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import { fitText, percent, r2, type MemCell, type MemFrame, type MemTopicDef, type Txt } from './bellek.ts';

// TLB: sayfa tablosu bellekte durduğu için her erişim iki bellek erişimi olurdu; biri tabloya, biri veriye. TLB, son
// kullanılan sayfa ve çerçeve çiftlerini tutan küçük ve hızlı bir önbellektir. Sayfa TLB'de varsa isabettir ve tabloya
// gidilmez; yoksa ıskadır, tabloya bakılır ve çift TLB'ye yazılır. TLB doluysa en uzun süredir kullanılmayan kayıt çıkar.
// Bellek erişimi 100 ns; TLB'ye bakma süresi ihmal edilir.

export const MEM_NS = 100;
export const PAGE_TABLE: readonly number[] = [3, 7, 1, 6, 0, 4];
export const PATTERNS = ['yerel', 'daginik'] as const;
export type Pattern = (typeof PATTERNS)[number];
// Yerel desen hep aynı üç sayfaya döner; dağınık desen altı sayfanın hepsini gezer.
export const SEQUENCES: Readonly<Record<Pattern, readonly number[]>> = {
  yerel: [0, 1, 0, 1, 2, 1, 2, 0, 2, 1, 0, 2],
  daginik: [0, 3, 5, 1, 0, 4, 2, 3, 5, 1, 4, 0],
};
export const SIZES = ['2', '4'] as const;
export type Size = (typeof SIZES)[number];
export type Params = { readonly desen: Pattern; readonly tlb: Size };
export const ALL_PARAMS: readonly Params[] = PATTERNS.flatMap((desen) => SIZES.map((tlb) => ({ desen, tlb })));

export interface Entry {
  readonly page: number;
  readonly frame: number;
  // Son kullanıldığı adım; en küçüğü çıkar.
  readonly used: number;
}
export interface Step {
  readonly page: number;
  readonly frame: number;
  readonly hit: boolean;
  // TLB'de bu adımda kullanılan ya da yazılan yuva.
  readonly slot: number;
  // Iskada çıkarılan sayfa; boş yuvaya yazıldıysa null.
  readonly evicted: number | null;
  readonly tlb: readonly (Entry | null)[];
  readonly ns: number;
}
export function simulate(p: Params): Step[] {
  let tlb: (Entry | null)[] = Array.from({ length: Number(p.tlb) }, () => null);
  return SEQUENCES[p.desen].map((page, t) => {
    const frame = PAGE_TABLE[page]!;
    let slot = tlb.findIndex((e) => e?.page === page);
    const hit = slot >= 0;
    let evicted: number | null = null;
    if (!hit) {
      slot = tlb.indexOf(null);
      if (slot < 0) {
        slot = tlb.reduce((best, e, i) => (e!.used < tlb[best]!.used ? i : best), 0);
        evicted = tlb[slot]!.page;
      }
    }
    tlb = tlb.map((e, i) => (i === slot ? { page, frame, used: t } : e));
    return { page, frame, hit, slot, evicted, tlb, ns: hit ? MEM_NS : 2 * MEM_NS };
  });
}
export function stats(p: Params) {
  const s = simulate(p);
  const hits = s.filter((x) => x.hit).length;
  return { hits, n: s.length, rate: hits / s.length, avg: r2(s.reduce((a, x) => a + x.ns, 0) / s.length) };
}

const P = (desen: Pattern, tlb: Size): Params => ({ desen, tlb });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yerel', '2') },
  { id: 'yerel2', show: 'calisma', p: P('yerel', '2') },
  { id: 'yerel4', show: 'calisma', p: P('yerel', '4') },
  { id: 'daginik4', show: 'calisma', p: P('daginik', '4') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const seq = SEQUENCES[p.desen];
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir', { t: p.tlb, m: MEM_NS, h: MEM_NS, x: 2 * MEM_NS }), part(`hazir-${p.desen}`, { list: seq.join('|'), k: new Set(seq).size })],
    };
  const x = stats(p);
  const body = [part('sonuc', { h: x.hits, n: x.n, r: percent(x.rate), a: x.avg })];
  body.push(part(new Set(seq).size <= Number(p.tlb) ? 'sonuc-sigar' : 'sonuc-sigmaz', { k: new Set(seq).size, t: p.tlb }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const tlb = cur ? cur.tlb : Array.from({ length: Number(p.tlb) }, () => null);
  const hits = shown.filter((x) => x.hit).length;
  const avg = k === 0 ? 0 : r2(shown.reduce((a, x) => a + x.ns, 0) / k);

  // Sayfa tablosu bellekte: ıskada bakılan satır kehribar.
  const table: MemCell[] = PAGE_TABLE.map((f, i) => ({ w: 1, text: `p${i}→${f}`, owner: 1 + (i % 4), mark: cur && !cur.hit && cur.page === i ? 'miss' : null }));
  // Erişim süreleri: her erişim süresiyle orantılı bir hücre; kalan yer çizilmez.
  const most = s.length * 2 * MEM_NS;
  const used = shown.reduce((a, x) => a + x.ns, 0);
  const times: MemCell[] = [
    ...shown.map((x): MemCell => ({ w: x.ns, text: fitText([String(x.ns)], x.ns, most), owner: null, mark: x.hit ? 'hit' : 'miss' })),
    ...(used < most ? [{ w: most - used, text: '', owner: null, mark: null, hidden: true }] : []),
  ];
  const note: Txt | null =
    cur === null
      ? null
      : cur.hit
        ? { key: 'tlb.notIsabet', vars: { p: cur.page, f: cur.frame } }
        : cur.evicted === null
          ? { key: 'tlb.notBos', vars: { p: cur.page, f: cur.frame } }
          : { key: 'tlb.notCikti', vars: { p: cur.page, f: cur.frame, e: cur.evicted } };
  const event: Txt | null = cur === null ? null : cur.hit ? { key: 'tlb.evIsabet', vars: { p: cur.page, n: cur.ns } } : { key: 'tlb.evIska', vars: { p: cur.page, n: cur.ns } };
  const x = stats(p);
  return {
    owners: PAGE_TABLE.map((_, i) => `p${i}`),
    addr: {
      title: { key: 'tlb.baslik' },
      op: cur ? { key: 'tlb.erisim', vars: { k } } : null,
      fields: cur
        ? [
            { name: { key: 'tlb.sayfa' }, value: String(cur.page), tone: 0 },
            { name: { key: 'tlb.cerceve' }, value: String(cur.frame), tone: 1 },
          ]
        : [],
      result: cur === null ? null : cur.hit ? { key: 'tlb.isabet' } : { key: 'tlb.iska' },
      mark: cur === null ? null : cur.hit ? 'hit' : 'miss',
    },
    mmu: {
      title: { key: 'tlb.tlb', vars: { t: p.tlb } },
      cols: [{ key: 'tlb.sayfa' }, { key: 'tlb.cerceve' }, { key: 'tlb.son' }],
      rows: tlb.map((e) => (e ? [String(e.page), String(e.frame), String(e.used + 1)] : ['-', '-', '-'])),
      hit: cur?.slot ?? null,
      mark: cur === null ? null : cur.hit ? 'hit' : 'miss',
      note,
    },
    memory: {
      title: { key: 'tlb.bellek', vars: { m: MEM_NS } },
      rows: [
        { label: { key: 'tlb.tablo' }, cells: table },
        { label: { key: 'tlb.sure' }, cells: times },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((y) => ({ text: `p${y.page}`, mark: y.hit ? 'hit' : 'miss' })),
      stats: k === 0 ? [] : [{ key: 'tlb.sayac', vars: { h: hits, n: k, r: percent(hits / k), a: avg } }],
    },
    time: k,
    event,
    summary: done ? { key: 'tlb.bitti', vars: { r: percent(x.rate), a: x.avg } } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  const x = stats(p);
  return { key: 'sonuc', vars: { r: percent(x.rate), a: x.avg } };
}

export const tlbDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'desen', options: PATTERNS },
    { key: 'tlb', options: SIZES },
  ],
  cell: cellOf,
};
