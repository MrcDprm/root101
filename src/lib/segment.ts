import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import { fitText, type MemCell, type MemFrame, type MemTopicDef, type Txt } from './bellek.ts';

// Segmentasyon: süreç belleğini programcının gördüğü parçalara, kesimlere böler; kod, veri ve yığın. Mantıksal adres
// kesim numarası ve kesim içindeki ofsettir. Kesim tablosunda her kesimin tabanı, sınırı ve izinleri vardır. MMU ofseti
// sınırla karşılaştırır, işlemi izinle karşılaştırır, sonra tabanı ekler. İki süreç aynı kod kesimini paylaşabilir.

export const MEMORY = 7000;
export const SEGMENTS = ['kod', 'veri', 'yigin'] as const;
export type Seg = (typeof SEGMENTS)[number];
export interface SegEntry {
  readonly base: number;
  readonly limit: number;
  readonly perm: 'RX' | 'RW';
}
export const PROCS = ['P1', 'P2'] as const;
export type Proc = (typeof PROCS)[number];
// Kod kesimi iki süreçte aynı yerde: paylaşılır.
export const TABLES: Readonly<Record<Proc, Readonly<Record<Seg, SegEntry>>>> = {
  P1: { kod: { base: 1400, limit: 1000, perm: 'RX' }, veri: { base: 6300, limit: 400, perm: 'RW' }, yigin: { base: 4300, limit: 400, perm: 'RW' } },
  P2: { kod: { base: 1400, limit: 1000, perm: 'RX' }, veri: { base: 4700, limit: 1000, perm: 'RW' }, yigin: { base: 3200, limit: 1100, perm: 'RW' } },
};
export const CHECKS = ['var', 'yok'] as const;
export type Check = (typeof CHECKS)[number];
export type Params = { readonly surec: Proc; readonly koruma: Check };
export const ALL_PARAMS: readonly Params[] = PROCS.flatMap((surec) => CHECKS.map((koruma) => ({ surec, koruma })));

export interface Access {
  readonly op: 'oku' | 'yaz';
  readonly seg: Seg;
  readonly d: number;
}
export const ACCESSES: readonly Access[] = [
  { op: 'oku', seg: 'kod', d: 300 },
  { op: 'yaz', seg: 'veri', d: 200 },
  { op: 'yaz', seg: 'kod', d: 100 },
  { op: 'yaz', seg: 'yigin', d: 450 },
];

export interface Result {
  readonly access: Access;
  // sinir: ofset sınırı aştı; izin: işlem izinli değil; paylasim: izin denetimi kapalıyken paylaşılan koda yazıldı.
  readonly kind: 'ok' | 'sinir' | 'izin' | 'paylasim';
  readonly physical: number | null;
}
// Tek erişimin çevirisi: MMU önce sınırı, sonra izni denetler, en son tabanı ekler.
export function translate(p: Params, access: Access): Result {
  const e = TABLES[p.surec][access.seg];
  if (access.d >= e.limit) return { access, kind: 'sinir', physical: null };
  const allowed = access.op === 'oku' || e.perm === 'RW';
  if (!allowed && p.koruma === 'var') return { access, kind: 'izin', physical: null };
  return { access, kind: allowed ? 'ok' : 'paylasim', physical: e.base + access.d };
}
const trapped = (r: Result) => r.kind === 'sinir' || r.kind === 'izin';
export function simulate(p: Params): Result[] {
  const out: Result[] = [];
  for (const access of ACCESSES) {
    const r = translate(p, access);
    out.push(r);
    if (trapped(r)) break;
  }
  return out;
}

const P = (surec: Proc, koruma: Check): Params => ({ surec, koruma });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('P1', 'var') },
  { id: 'p1', show: 'calisma', p: P('P1', 'var') },
  { id: 'p2', show: 'calisma', p: P('P2', 'var') },
  { id: 'yok', show: 'calisma', p: P('P1', 'yok') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const accessName = (a: Access) => `@${a.seg} ${a.d}`;

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const t = TABLES[p.surec];
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [
        part('hazir', { s: p.surec, kb: t.kod.base, kl: t.kod.limit, vb: t.veri.base, vl: t.veri.limit, yb: t.yigin.base, yl: t.yigin.limit }),
        part(`hazir-${p.koruma}`),
      ],
    };
  const rs = simulate(p);
  const body = [part('sonuc', { list: rs.filter((x) => x.kind === 'ok').map((x) => `${accessName(x.access)}→${x.physical}`).join('|') })];
  for (const x of rs) {
    const e = t[x.access.seg];
    if (x.kind === 'paylasim') body.push(part('sonuc-paylasim', { a: x.access.d, p: x.physical! }));
    if (x.kind === 'izin') body.push(part('sonuc-izin', { a: x.access.d }));
    if (x.kind === 'sinir') body.push(part('sonuc-sinir', { k: `@${x.access.seg}`, a: x.access.d, l: e.limit, s: p.surec }));
  }
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Bellek düzeni: işletim sistemi, paylaşılan kod ve iki sürecin veri ile yığını; aralarda boşluk.
interface Region {
  readonly start: number;
  readonly size: number;
  readonly owner: number | null;
  readonly names: readonly string[];
  readonly proc: Proc | 'ortak' | null;
  readonly seg: Seg | null;
}
export function regions(): Region[] {
  const used: Region[] = [{ start: 0, size: 1400, owner: 0, names: [], proc: null, seg: null }];
  used.push({ start: TABLES.P1.kod.base, size: TABLES.P1.kod.limit, owner: 4, names: [], proc: 'ortak', seg: 'kod' });
  for (const proc of PROCS)
    for (const seg of ['veri', 'yigin'] as const) {
      const e = TABLES[proc][seg];
      used.push({ start: e.base, size: e.limit, owner: PROCS.indexOf(proc) + 1, names: [proc], proc, seg });
    }
  used.sort((a, b) => a.start - b.start);
  const out: Region[] = [];
  let at = 0;
  for (const r of used) {
    if (r.start > at) out.push({ start: at, size: r.start - at, owner: null, names: [], proc: null, seg: null });
    out.push(r);
    at = r.start + r.size;
  }
  if (at < MEMORY) out.push({ start: at, size: MEMORY - at, owner: null, names: [], proc: null, seg: null });
  return out;
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const t = TABLES[p.surec];
  const rs = simulate(p);
  const k = shownTicks(stage.show, rs.length, q);
  const cur = k > 0 ? rs[k - 1]! : null;
  const done = stage.show === 'calisma' && k === rs.length;
  const shown = rs.slice(0, k);
  const corrupted = shown.some((x) => x.kind === 'paylasim');
  const mark = (x: Result): MemCell['mark'] => (trapped(x) ? 'trap' : x.kind === 'paylasim' ? 'fault' : 'ok');
  const hitAt = cur && cur.physical !== null ? cur.physical : null;

  const cells: MemCell[] = regions().map((r) => {
    const inside = hitAt !== null && hitAt >= r.start && hitAt < r.start + r.size;
    const text: Txt =
      r.owner === 0 ? { key: 'os' } : r.proc === 'ortak' ? { key: 'segment.ortak' } : r.owner === null ? fitText([String(r.size)], r.size, MEMORY) : fitText(r.names, r.size, MEMORY);
    return { w: r.size, text, owner: r.owner, mark: r.proc === 'ortak' && corrupted ? 'fault' : inside ? 'ok' : null };
  });

  const segIndex = cur ? SEGMENTS.indexOf(cur.access.seg) : null;
  const e = cur ? t[cur.access.seg] : null;
  const note: Txt | null =
    cur === null || e === null
      ? null
      : cur.kind === 'sinir'
        ? { key: 'segment.notSinir', vars: { a: cur.access.d, l: e.limit } }
        : cur.kind === 'izin'
          ? { key: 'segment.notIzin', vars: { i: e.perm } }
          : cur.kind === 'paylasim'
            ? { key: 'segment.notKapali' }
            : { key: 'segment.notOk', vars: { a: cur.access.d, l: e.limit, b: e.base, p: cur.physical! } };
  const event: Txt | null =
    cur === null
      ? null
      : cur.kind === 'ok'
        ? { key: `segment.ev-${cur.access.op}`, vars: { s: p.surec, i: SEGMENTS.indexOf(cur.access.seg), a: cur.access.d, p: cur.physical! } }
        : { key: `segment.ev-${cur.kind}`, vars: { a: cur.access.d } };
  const last = rs.at(-1)!;
  const summary: Txt | null = !done ? null : trapped(last) ? { key: corrupted ? 'segment.bittiIkisi' : 'segment.bittiTuzak', vars: { s: p.surec } } : { key: 'segment.bittiBozuk', vars: { s: p.surec } };
  return {
    owners: ['os', ...PROCS, 'ortak'],
    addr: {
      title: { key: 'segment.baslik' },
      op: cur ? { key: `segment.${cur.access.op}`, vars: { s: p.surec } } : null,
      fields: cur
        ? [
            { name: { key: 'segment.kesim' }, value: String(SEGMENTS.indexOf(cur.access.seg)), tone: 0 },
            { name: { key: 'segment.ofset' }, value: String(cur.access.d), tone: 1 },
          ]
        : [],
      result: cur === null ? null : trapped(cur) ? { key: `segment.tuzak-${cur.kind}` } : { key: 'segment.fiziksel', vars: { p: cur.physical! } },
      mark: cur === null ? null : mark(cur),
    },
    mmu: {
      title: { key: 'segment.tablo', vars: { s: p.surec } },
      cols: [{ key: 'segment.kesim' }, { key: 'segment.taban' }, { key: 'segment.sinir' }, { key: 'segment.izin' }],
      rows: SEGMENTS.map((s) => [{ key: `segment.satir.${s}` }, String(t[s].base), String(t[s].limit), p.koruma === 'var' ? t[s].perm : '-']),
      hit: segIndex,
      mark: cur === null ? null : mark(cur),
      note,
    },
    memory: { title: { key: 'segment.bellek' }, rows: [{ label: { key: 'ram' }, cells }] },
    trace: {
      slots: ACCESSES.length,
      items: shown.map((x) => ({ text: trapped(x) ? `${x.access.d}→✕` : `${x.access.d}→${x.physical}`, mark: mark(x) })),
      stats: k === 0 ? [] : [{ key: 'segment.sayac', vars: { n: shown.filter((x) => x.kind === 'ok').length, t: shown.filter(trapped).length, b: shown.filter((x) => x.kind === 'paylasim').length } }],
    },
    time: k,
    event,
    summary,
    done,
  };
}

export function cellOf(p: Params): Said {
  const rs = simulate(p);
  const last = rs.at(-1)!;
  const bad = rs.some((y) => y.kind === 'paylasim');
  if (!trapped(last)) return { key: 'bozuk', vars: {} };
  // Bu ayarlarda sınır tuzağı yalnız kod bozulduktan sonra gelir; tek başına gelen tuzak izin tuzağıdır.
  return { key: bad ? 'ikisi' : 'izin', vars: {} };
}

export const segmentDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'surec', options: PROCS },
    { key: 'koruma', options: CHECKS },
  ],
  cell: cellOf,
};
