import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import { r2, type MemCell, type MemFrame, type MemTopicDef, type Txt } from './bellek.ts';

// Sanal bellek: sürecin bütün sayfalarının bellekte olması gerekmez; sayfalar diskte durur ve ilk kullanıldıklarında
// belleğe getirilir. Sayfa tablosunda geçerli biti sıfır olan sayfaya erişim sayfa hatasıdır: işlemci tuzağa düşer,
// işletim sistemi boş bir çerçeve bulur, sayfayı diskten okur, tabloyu günceller ve komutu yeniden başlatır.
// Bu derste boş çerçeve yeter; hiçbir sayfa çıkarılmaz. Sayfa değiştirme ayrı bir konudur.

export const FRAMES = 8;
// f0 ve f1 işletim sisteminin; sayfalar boş çerçevelere sırayla yerleşir.
export const OS_FRAMES = 2;
export const PAGES = 6;
export const MEM_NS = 200;
export const ORDERS = ['yerel', 'genis'] as const;
export type Order = (typeof ORDERS)[number];
export const SEQUENCES: Readonly<Record<Order, readonly number[]>> = {
  yerel: [0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0],
  genis: [0, 1, 2, 3, 4, 5, 0, 2, 4, 1, 3, 5],
};
export const DISKS = ['hdd', 'ssd'] as const;
export type Disk = (typeof DISKS)[number];
// Sayfa hatasının süresi, mikrosaniye: sabit diskte 8 ms, SSD'de 0,1 ms.
export const FAULT_US: Readonly<Record<Disk, number>> = { hdd: 8000, ssd: 100 };
export type Params = { readonly dizi: Order; readonly disk: Disk };
export const ALL_PARAMS: readonly Params[] = ORDERS.flatMap((dizi) => DISKS.map((disk) => ({ dizi, disk })));

export interface Step {
  readonly page: number;
  readonly fault: boolean;
  readonly frame: number;
  // Sayfa tablosu: sayfa başına çerçeve ya da diskte.
  readonly table: readonly (number | null)[];
  readonly us: number;
}
export function simulate(p: Params): Step[] {
  let table: (number | null)[] = Array.from({ length: PAGES }, () => null);
  let next = OS_FRAMES;
  return SEQUENCES[p.dizi].map((page) => {
    const fault = table[page] === null;
    if (fault) {
      const f = next++;
      table = table.map((x, i) => (i === page ? f : x));
    }
    return { page, fault, frame: table[page]!, table, us: fault ? FAULT_US[p.disk] : MEM_NS / 1000 };
  });
}
export function stats(p: Params) {
  const s = simulate(p);
  const faults = s.filter((x) => x.fault).length;
  return { faults, n: s.length, avg: r2(s.reduce((a, x) => a + x.us, 0) / s.length) };
}

const P = (dizi: Order, disk: Disk): Params => ({ dizi, disk });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yerel', 'hdd') },
  { id: 'yerel', show: 'calisma', p: P('yerel', 'hdd') },
  { id: 'genis', show: 'calisma', p: P('genis', 'hdd') },
  { id: 'ssd', show: 'calisma', p: P('genis', 'ssd') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const seq = SEQUENCES[p.dizi];
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [
        part('hazir', { n: PAGES, f: FRAMES - OS_FRAMES, m: MEM_NS }),
        part(`hazir-${p.disk}`, { d: FAULT_US[p.disk] / 1000 }),
        part('hazir-dizi', { list: seq.join('|'), k: new Set(seq).size }),
      ],
    };
  const x = stats(p);
  return { title: part('b-calisma'), body: [part('sonuc', { f: x.faults, n: x.n, a: x.avg }), part('sonuc-neden', { k: new Set(seq).size })] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const table = cur ? cur.table : Array.from({ length: PAGES }, () => null);
  const faults = shown.filter((x) => x.fault).length;
  const avg = k === 0 ? 0 : r2(shown.reduce((a, x) => a + x.us, 0) / k);
  const owner = (page: number) => 1 + (page % 4);

  const tableRow: MemCell[] = table.map((f, i) => ({
    w: 1,
    text: f === null ? `p${i} -` : `p${i} f${f}`,
    owner: f === null ? null : owner(i),
    mark: cur && cur.page === i ? (cur.fault ? 'miss' : 'ok') : null,
  }));
  const ram: MemCell[] = Array.from({ length: FRAMES }, (_, f) => {
    if (f < OS_FRAMES) return { w: 1, text: { key: 'os' }, owner: 0, mark: null };
    const page = table.indexOf(f);
    return { w: 1, text: page < 0 ? `f${f}` : `p${page}`, owner: page < 0 ? null : owner(page), mark: cur && cur.frame === f ? (cur.fault ? 'new' : 'ok') : null };
  });
  const disk: MemCell[] = Array.from({ length: PAGES }, (_, i) => ({ w: 1, text: `p${i}`, owner: null, mark: cur && cur.fault && cur.page === i ? 'miss' : null }));

  const note: Txt | null = cur === null ? null : cur.fault ? { key: 'sanal.notHata', vars: { p: cur.page, f: cur.frame } } : { key: 'sanal.notVar', vars: { p: cur.page, f: cur.frame } };
  const event: Txt | null = cur === null ? null : cur.fault ? { key: 'sanal.evHata', vars: { p: cur.page, f: cur.frame } } : { key: 'sanal.evVar', vars: { p: cur.page, f: cur.frame } };
  const x = stats(p);
  return {
    owners: ['os', ...Array.from({ length: PAGES }, (_, i) => `p${i}`)],
    addr: {
      title: { key: 'sanal.baslik' },
      op: cur ? { key: 'sanal.erisim', vars: { k } } : null,
      fields: cur
        ? [
            { name: { key: 'sanal.sayfa' }, value: String(cur.page), tone: 0 },
            { name: { key: 'sanal.gecerli' }, value: cur.fault ? '0' : '1', tone: 1 },
          ]
        : [],
      result: cur === null ? null : cur.fault ? { key: 'sanal.hata' } : { key: 'sanal.bellekte', vars: { f: cur.frame } },
      mark: cur === null ? null : cur.fault ? 'miss' : 'ok',
    },
    mmu: {
      title: { key: 'sanal.sure' },
      cols: [{ key: 'sanal.olay' }, { key: 'sanal.zaman' }],
      rows: [
        [{ key: 'sanal.erisimSatir' }, `${MEM_NS} ns`],
        [{ key: `sanal.hataSatir.${p.disk}` }, { key: 'sanal.ms', vars: { d: FAULT_US[p.disk] / 1000 } }],
      ],
      hit: cur === null ? null : cur.fault ? 1 : 0,
      mark: cur === null ? null : cur.fault ? 'miss' : 'ok',
      note,
    },
    memory: {
      title: { key: 'sanal.bellek' },
      rows: [
        { label: { key: 'sanal.tablo' }, cells: tableRow },
        { label: { key: 'ram' }, cells: ram },
        { label: { key: 'disk' }, cells: disk },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((y) => ({ text: `p${y.page}`, mark: y.fault ? 'miss' : 'ok' })),
      stats: k === 0 ? [] : [{ key: 'sanal.sayac', vars: { f: faults, n: k, a: avg } }],
    },
    time: k,
    event,
    summary: done ? { key: 'sanal.bitti', vars: { f: x.faults, a: x.avg } } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  const x = stats(p);
  return { key: 'sonuc', vars: { f: x.faults, a: x.avg } };
}

export const sanalDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'dizi', options: ORDERS },
    { key: 'disk', options: DISKS },
  ],
  cell: cellOf,
};
