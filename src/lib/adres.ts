import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Mantıksal ve fiziksel adres: süreç belleği sıfırdan başlıyormuş gibi mantıksal adres üretir. MMU her adrese taban
// yazmacını ekler ve önce adresi sınır yazmacıyla karşılaştırır; sınırı aşan adres tuzağa düşer, işletim sistemi süreci
// durdurur. Sınır denetimi kapalıysa adres başka bir sürecin belleğine gider.

export interface Region {
  readonly owner: number;
  readonly start: number;
  readonly size: number;
}
// Sahipler: işletim sistemi ve üç süreç. Bellek 4000 bayt.
export const OWNERS = ['os', 'P1', 'P2', 'P3'] as const;
export const MEMORY = 4000;
export const REGIONS: readonly Region[] = [
  { owner: 0, start: 0, size: 1400 },
  { owner: 1, start: 1400, size: 600 },
  { owner: 2, start: 2000, size: 800 },
  { owner: 3, start: 2800, size: 800 },
];
export const PROCS = ['P1', 'P2'] as const;
export type Proc = (typeof PROCS)[number];
export const CHECKS = ['var', 'yok'] as const;
export type Check = (typeof CHECKS)[number];
export type Params = { readonly surec: Proc; readonly sinir: Check };
export const ALL_PARAMS: readonly Params[] = PROCS.flatMap((surec) => CHECKS.map((sinir) => ({ surec, sinir })));

export interface Access {
  readonly op: 'oku' | 'yaz';
  readonly a: number;
}
// İki süreç de aynı mantıksal adresleri üretir.
export const ACCESSES: readonly Access[] = [
  { op: 'oku', a: 120 },
  { op: 'yaz', a: 450 },
  { op: 'yaz', a: 850 },
];

export const regionOf = (p: Proc) => REGIONS[PROCS.indexOf(p) + 1]!;
export const ownerAt = (addr: number) => REGIONS.find((r) => addr >= r.start && addr < r.start + r.size)?.owner ?? null;

export interface Result {
  readonly access: Access;
  readonly kind: 'ok' | 'tuzak' | 'ihlal';
  readonly physical: number | null;
  // İhlalde adresin düştüğü bölgenin sahibi.
  readonly victim: number | null;
}
export function simulate(p: Params): Result[] {
  const r = regionOf(p.surec);
  const out: Result[] = [];
  for (const access of ACCESSES) {
    if (p.sinir === 'var' && access.a >= r.size) {
      out.push({ access, kind: 'tuzak', physical: null, victim: null });
      break;
    }
    const physical = r.start + access.a;
    const owner = ownerAt(physical);
    out.push({ access, kind: owner === r.owner ? 'ok' : 'ihlal', physical, victim: owner === r.owner ? null : owner });
  }
  return out;
}

const P = (surec: Proc, sinir: Check): Params => ({ surec, sinir });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('P1', 'var') },
  { id: 'p1', show: 'calisma', p: P('P1', 'var') },
  { id: 'p2', show: 'calisma', p: P('P2', 'var') },
  { id: 'yok', show: 'calisma', p: P('P1', 'yok') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const ownerName = (o: number) => OWNERS[o]!;
const goodList = (rs: readonly Result[]) =>
  rs
    .filter((x) => x.kind === 'ok')
    .map((x) => `${x.access.a}→${x.physical}`)
    .join('|');

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const r = regionOf(p.surec);
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir', { s: p.surec, b: r.start, l: r.size }), part(`hazir-${p.sinir}`, { list: ACCESSES.map((a) => a.a).join('|') })],
    };
  const rs = simulate(p);
  const last = rs.at(-1)!;
  const body = [part('sonuc', { list: goodList(rs) })];
  if (last.kind === 'tuzak') body.push(part('sonuc-tuzak', { a: last.access.a, l: r.size, s: p.surec }));
  if (last.kind === 'ihlal') body.push(part('sonuc-ihlal', { a: last.access.a, p: last.physical!, o: ownerName(last.victim!) }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const r = regionOf(p.surec);
  const rs = simulate(p);
  const k = shownTicks(stage.show, rs.length, q);
  const cur = k > 0 ? rs[k - 1]! : null;
  const done = stage.show === 'calisma' && k === rs.length;
  // Bu adımda yazılan bölge yeşil, bozulan yabancı bölge kırmızı çerçevelidir.
  const hitOwner = cur?.kind === 'ok' ? r.owner : cur?.kind === 'ihlal' ? cur.victim : null;
  const corrupted = new Set(rs.slice(0, k).filter((x) => x.kind === 'ihlal').map((x) => x.victim!));
  const used = REGIONS.reduce((s, x) => s + x.size, 0);
  const cells: MemCell[] = [
    ...REGIONS.map(
      (x): MemCell => ({
        w: x.size,
        text: x.owner === 0 ? { key: 'os' } : `${ownerName(x.owner)} ${x.start}`,
        owner: x.owner,
        mark: corrupted.has(x.owner) ? 'fault' : x.owner === hitOwner ? 'ok' : null,
      }),
    ),
    { w: MEMORY - used, text: { key: 'bos' }, owner: null, mark: null },
  ];
  const note: Txt | null = cur === null ? null : cur.kind === 'tuzak' ? { key: 'adres.notTuzak', vars: { a: cur.access.a, l: r.size } } : p.sinir === 'yok' ? { key: 'adres.notYok' } : { key: 'adres.notOk', vars: { a: cur.access.a, l: r.size, b: r.start, p: cur.physical! } };
  const event: Txt | null =
    cur === null
      ? null
      : cur.kind === 'ok'
        ? { key: 'adres.evOk', vars: { s: p.surec, a: cur.access.a, p: cur.physical! } }
        : cur.kind === 'tuzak'
          ? { key: 'adres.evTuzak', vars: { a: cur.access.a } }
          : { key: 'adres.evIhlal', vars: { s: p.surec, o: ownerName(cur.victim!) } };
  const last = rs.at(-1)!;
  // Her ayarda son erişim ya tuzağa düşer ya da başka bir sürecin belleğine gider.
  const summary: Txt | null = !done ? null : last.kind === 'tuzak' ? { key: 'adres.bittiTuzak', vars: { s: p.surec } } : { key: 'adres.bittiIhlal', vars: { o: ownerName(last.victim!) } };
  const shown = rs.slice(0, k);
  return {
    owners: [...OWNERS],
    addr: {
      title: { key: 'adres.baslik' },
      op: cur ? { key: `adres.${cur.access.op}`, vars: { s: p.surec } } : null,
      fields: cur ? [{ name: { key: 'adres.alan' }, value: String(cur.access.a), tone: 2 }] : [],
      result: cur === null ? null : cur.kind === 'tuzak' ? { key: 'adres.tuzak' } : { key: 'adres.fiziksel', vars: { p: cur.physical! } },
      mark: cur === null ? null : cur.kind === 'tuzak' ? 'trap' : cur.kind === 'ihlal' ? 'fault' : 'ok',
    },
    mmu: {
      title: { key: 'adres.mmu' },
      cols: [{ key: 'adres.yazmac' }, { key: 'adres.deger' }],
      rows: [
        [{ key: 'adres.taban' }, String(r.start)],
        [{ key: 'adres.sinir' }, p.sinir === 'var' ? String(r.size) : '-'],
      ],
      hit: cur === null ? null : cur.kind === 'tuzak' ? 1 : 0,
      mark: cur === null ? null : cur.kind === 'tuzak' ? 'trap' : 'ok',
      note,
    },
    memory: {
      title: { key: 'adres.bellek' },
      rows: [
        { label: { key: 'ram' }, cells },
        // Sürecin kendi gördüğü alan: 0'dan sınıra kadar, fiziksel bölgesinin tam altında.
        {
          label: { key: 'adres.mantiksal', vars: { s: p.surec } },
          cells: [
            { w: r.start, text: '', owner: null, mark: null, hidden: true },
            { w: r.size, text: `0-${r.size - 1}`, owner: r.owner, mark: cur?.kind === 'ok' ? 'ok' : null },
            { w: MEMORY - r.start - r.size, text: '', owner: null, mark: null, hidden: true },
          ],
        },
      ],
    },
    trace: {
      slots: ACCESSES.length,
      items: shown.map((x) => ({ text: x.kind === 'tuzak' ? `${x.access.a}→✕` : `${x.access.a}→${x.physical}`, mark: x.kind === 'tuzak' ? 'trap' : x.kind === 'ihlal' ? 'fault' : 'ok' })),
      stats: k === 0 ? [] : [{ key: 'adres.sayac', vars: { n: shown.filter((x) => x.kind === 'ok').length, t: shown.filter((x) => x.kind === 'tuzak').length, b: shown.filter((x) => x.kind === 'ihlal').length } }],
    },
    time: k,
    event,
    summary,
    done,
  };
}
// Sonuç tablosunun hücresi: son erişimin sonucu.
export function cellOf(p: Params): Said {
  const rs = simulate(p);
  const last = rs.at(-1)!;
  if (last.kind === 'tuzak') return { key: 'tuzak', vars: { a: last.access.a } };
  return { key: 'ihlal', vars: { a: last.access.a, o: ownerName(last.victim!) } };
}

export const adresDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'surec', options: PROCS },
    { key: 'sinir', options: CHECKS },
  ],
  cell: cellOf,
};
