import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Disk planlama: kuyruktaki okuma isteklerinin sırası kafanın ne kadar yol gideceğini belirler. FCFS geliş sırasıyla,
// SSTF en yakını seçerek, SCAN bir yönde uca kadar gidip dönerek, C-SCAN yalnız bir yönde karşılayıp uca varınca başa
// dönerek, LOOK SCAN gibi ama uca gitmeden son istekte dönerek ilerler. Başa dönüş de kafa hareketidir ve toplama girer.
// SSTF'de eşit uzaklıkta küçük silindir seçilir.

export const QUEUE: readonly number[] = [98, 183, 37, 122, 14, 124, 65, 67];
export const HEAD = 53;
export const MAX = 199;
export const ALGOS = ['fcfs', 'sstf', 'scan', 'cscan', 'look'] as const;
export type Algo = (typeof ALGOS)[number];
export const ALGO_NAME: Readonly<Record<Algo, string>> = { fcfs: 'FCFS', sstf: 'SSTF', scan: 'SCAN', cscan: 'C-SCAN', look: 'LOOK' };
export const DIRS = ['asagi', 'yukari'] as const;
export type Dir = (typeof DIRS)[number];
export type Params = { readonly algoritma: Algo; readonly yon: Dir };
export const ALL_PARAMS: readonly Params[] = ALGOS.flatMap((algoritma) => DIRS.map((yon) => ({ algoritma, yon })));
// Yöne bakan algoritmalar; FCFS ve SSTF yönü kullanmaz.
export const usesDir = (a: Algo) => a === 'scan' || a === 'cscan' || a === 'look';

export type Kind = 'istek' | 'uc' | 'donus';
export interface Move {
  readonly from: number;
  readonly to: number;
  readonly kind: Kind;
  readonly dist: number;
}

// SSTF sırası: her seferinde kafaya en yakın istek; eşitlikte küçük silindir.
export function sstfOrder(head: number, queue: readonly number[]): number[] {
  const left = [...queue];
  const out: number[] = [];
  let at = head;
  while (left.length > 0) {
    const best = left.reduce((b, x) => (Math.abs(x - at) < Math.abs(b - at) || (Math.abs(x - at) === Math.abs(b - at) && x < b) ? x : b));
    left.splice(left.indexOf(best), 1);
    out.push(best);
    at = best;
  }
  return out;
}
// Bir sıranın toplam kafa hareketi.
export const seekOf = (head: number, order: readonly number[]) => order.reduce((s, x, i) => s + Math.abs(x - (i === 0 ? head : order[i - 1]!)), 0);

// Kafanın uğrayacağı silindirler sırayla; istek, istek olmayan uç ya da başa dönüş.
function route(p: Params): { to: number; kind: Kind }[] {
  const req = (to: number) => ({ to, kind: 'istek' as const });
  if (p.algoritma === 'fcfs') return QUEUE.map(req);
  if (p.algoritma === 'sstf') return sstfOrder(HEAD, QUEUE).map(req);
  const down = QUEUE.filter((x) => x <= HEAD).sort((a, b) => b - a);
  const up = QUEUE.filter((x) => x > HEAD).sort((a, b) => a - b);
  const [first, second] = p.yon === 'asagi' ? [down, up] : [up, down];
  const edge = p.yon === 'asagi' ? 0 : MAX;
  const other = p.yon === 'asagi' ? MAX : 0;
  const out = first.map(req);
  if (p.algoritma === 'look') return [...out, ...second.map(req)];
  if (p.algoritma === 'scan') return [...out, { to: edge, kind: 'uc' }, ...second.map(req)];
  // C-SCAN: uca gider, öbür uca döner ve aynı yönde karşılamaya devam eder.
  const rest = [...second].reverse();
  return [...out, { to: edge, kind: 'uc' }, { to: other, kind: 'donus' }, ...rest.map(req)];
}
export function simulate(p: Params): Move[] {
  let at = HEAD;
  return route(p).map((r) => {
    const m = { from: at, to: r.to, kind: r.kind, dist: Math.abs(r.to - at) };
    at = r.to;
    return m;
  });
}
export const totalOf = (p: Params) => simulate(p).reduce((s, m) => s + m.dist, 0);
export const BEST = Math.min(...ALL_PARAMS.map(totalOf));

const P = (algoritma: Algo, yon: Dir): Params => ({ algoritma, yon });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('fcfs', 'asagi') },
  { id: 'fcfs', show: 'calisma', p: P('fcfs', 'asagi') },
  { id: 'sstf', show: 'calisma', p: P('sstf', 'asagi') },
  { id: 'scan', show: 'calisma', p: P('scan', 'asagi') },
  { id: 'cscan', show: 'calisma', p: P('cscan', 'yukari') },
  { id: 'look', show: 'calisma', p: P('look', 'asagi') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const a = ALGO_NAME[p.algoritma];
  if (stage.show === 'hazir') {
    const body = [part('hazir', { h: HEAD, list: QUEUE.join(', '), m: MAX }), part(`hazir-${p.algoritma}`)];
    if (usesDir(p.algoritma)) body.push(part(`hazir-yon-${p.yon}`));
    return { title: part('b-hazir'), body };
  }
  const s = simulate(p);
  const t = totalOf(p);
  const body = [part('sonuc', { a, s: t })];
  const jump = s.find((m) => m.kind === 'donus');
  if (jump) body.push(part('sonuc-donus', { j: jump.dist }));
  if (p.algoritma === 'sstf') body.push(part('sonuc-sstf'));
  if (p.algoritma !== 'fcfs') body.push(part('sonuc-fcfs', { f: totalOf(P('fcfs', p.yon)) }));
  if (t === BEST) body.push(part('sonuc-en-iyi'));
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
  const a = ALGO_NAME[p.algoritma];
  const sum = shown.reduce((x, m) => x + m.dist, 0);
  const served = new Set(shown.filter((m) => m.kind === 'istek').map((m) => m.to));
  // Kuyruk tablosu: bu hareketten önce karşılanmış istekler boş, bekleyenlerin kafaya uzaklığı yazılır.
  const before = new Set(shown.slice(0, -1).filter((m) => m.kind === 'istek').map((m) => m.to));
  const from = cur ? cur.from : HEAD;

  let note: Txt | null = null;
  if (cur?.kind === 'uc') note = { key: 'disk.notUc', vars: { t: cur.to } };
  else if (cur?.kind === 'donus') note = { key: 'disk.notDonus', vars: { t: cur.to } };
  else if (cur) note = { key: p.algoritma === 'fcfs' ? 'disk.notSira' : p.algoritma === 'sstf' ? 'disk.notYakin' : 'disk.notYon', vars: { t: cur.to, d: cur.dist } };

  return {
    owners: ['0', 'istek'],
    addr: {
      title: { key: 'disk.baslik' },
      op: usesDir(p.algoritma) ? { key: `disk.yon.${p.yon}`, vars: { a } } : a,
      fields: cur
        ? [
            { name: { key: 'disk.kafa' }, value: String(cur.from), tone: 0 },
            { name: { key: 'disk.hedef' }, value: String(cur.to), tone: 1 },
            { name: { key: 'disk.yol' }, value: String(cur.dist), tone: 2 },
          ]
        : [{ name: { key: 'disk.kafa' }, value: String(HEAD), tone: 0 }],
      result: cur === null ? null : { key: `disk.res.${cur.kind}`, vars: { s: sum } },
      mark: cur === null ? null : cur.kind === 'istek' ? 'ok' : 'miss',
    },
    mmu: {
      title: { key: 'disk.tablo' },
      cols: QUEUE.map(String),
      rows: [QUEUE.map((x) => (before.has(x) ? '-' : String(Math.abs(x - from))))],
      hit: null,
      mark: cur === null ? null : cur.kind === 'istek' ? 'ok' : 'miss',
      note,
    },
    memory: {
      title: { key: 'disk.bellek', vars: { m: MAX } },
      rows: [],
      chart: {
        max: MAX,
        slots: s.length + 1,
        points: [{ at: HEAD, jump: false, mark: null }, ...shown.map((m) => ({ at: m.to, jump: m.kind === 'donus', mark: m.kind === 'istek' ? ('ok' as const) : null }))],
      },
    },
    trace: {
      slots: s.length,
      items: shown.map((m) => ({ text: String(m.to), mark: m.kind === 'istek' ? 'ok' : null })),
      stats: k === 0 ? [] : [{ key: 'disk.sayac', vars: { s: sum, n: served.size, q: QUEUE.length } }],
    },
    time: k,
    event: cur === null ? null : { key: `disk.ev.${cur.kind}`, vars: { f: cur.from, t: cur.to, d: cur.dist } },
    summary: done ? { key: 'disk.bitti', vars: { a, s: totalOf(p) } } : null,
    done,
  };
}

export function cellOf(p: Params): Said {
  return { key: 'toplam', vars: { s: totalOf(p) } };
}

export const diskDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'algoritma', options: ALGOS },
    { key: 'yon', options: DIRS },
  ],
  cell: cellOf,
};
