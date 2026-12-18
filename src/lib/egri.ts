import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { inverse } from './moduler.ts';

// Eliptik eğri: y² = x³ + 2x + 2 mod 17 eğrisinin noktaları, nokta toplama işlemiyle bir grup kurar. P = 5, 1
// noktasının katları P, 2P, 3P ... diye 19 adımda başa döner. Gizli anahtar bir k sayısı, açık anahtar kP noktasıdır.
// kP tek tek eklenerek k - 1 işlemde bulunur; ikiye katlayıp ekleyerek k'nin bit sayısı kadar adımda bulunur. Q = kP
// noktasından k'yı geri bulmanın hızlı yolu bilinmez; eliptik eğri ayrık logaritması.

export const METHODS = ['tek', 'katla'] as const;
export type Method = (typeof METHODS)[number];
export const SCALARS = [11, 16] as const;
export type Scalar = (typeof SCALARS)[number];
export type Params = { readonly yontem: Method; readonly k: Scalar };
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((yontem) => SCALARS.map((k) => ({ yontem, k })));

export const FIELD = 17;
export const CURVE_A = 2;
export const CURVE_B = 2;
export type Point = readonly [number, number];
export const BASE: Point = [5, 1];
const mod = (x: number) => ((x % FIELD) + FIELD) % FIELD;
export const onCurve = ([x, y]: Point) => mod(y * y) === mod(x * x * x + CURVE_A * x + CURVE_B);
// Nokta toplama; iki nokta aynıysa teğetin, farklıysa kirişin eğimiyle. Sonsuzdaki nokta null.
export function add(p: Point | null, q: Point | null): Point | null {
  if (p === null) return q;
  if (q === null) return p;
  const [x1, y1] = p;
  const [x2, y2] = q;
  if (x1 === x2 && mod(y1 + y2) === 0) return null;
  const slope = x1 === x2 && y1 === y2 ? mod((3 * x1 * x1 + CURVE_A) * inverse(mod(2 * y1), FIELD)!) : mod((y2 - y1) * inverse(mod(x2 - x1), FIELD)!);
  const x3 = mod(slope * slope - x1 - x2);
  return [x3, mod(slope * (x1 - x3) - y1)];
}
// P'nin katları: multiples()[i - 1] = iP; 19P sonsuzdaki noktadır.
export function multiples(): (Point | null)[] {
  const out: (Point | null)[] = [];
  let q: Point | null = null;
  for (let i = 1; i <= 19; i++) {
    q = add(q, BASE);
    out.push(q);
  }
  return out;
}
export const ORDER = multiples().findIndex((x) => x === null) + 1;
export const nth = (i: number) => multiples()[i - 1]!;
export const show = (q: Point) => `${q[0]}, ${q[1]}`;
export const bitsOf = (k: number) => k.toString(2);

export interface Step {
  readonly op: 'topla' | 'katla';
  // Önceki ve yeni kat.
  readonly from: number;
  readonly to: number;
}
export function simulate(p: Params): Step[] {
  if (p.yontem === 'tek') return Array.from({ length: p.k - 1 }, (_, i) => ({ op: 'topla', from: i + 1, to: i + 2 }));
  const out: Step[] = [];
  let i = 1;
  for (const bit of bitsOf(p.k).slice(1)) {
    out.push({ op: 'katla', from: i, to: 2 * i });
    i *= 2;
    if (bit === '1') {
      out.push({ op: 'topla', from: i, to: i + 1 });
      i += 1;
    }
  }
  return out;
}
// Adımları gerçekten uygular: her adımda nokta ikiye katlanır ya da P eklenir.
export function walk(p: Params): Point[] {
  let q: Point = BASE;
  return simulate(p).map((s) => {
    q = (s.op === 'katla' ? add(q, q) : add(q, BASE))!;
    return q;
  });
}
export const ops = (p: Params) => simulate(p).length;

const P = (yontem: Method, k: Scalar): Params => ({ yontem, k });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('tek', 11) },
  { id: 'tek', show: 'calisma', p: P('tek', 11) },
  { id: 'katla', show: 'calisma', p: P('katla', 11) },
  { id: 'buyuk', show: 'calisma', p: P('katla', 16) },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const q = nth(p.k)!;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { k: p.k, n: ORDER }), part(`hazir-${p.yontem}`, { b: bitsOf(p.k) })] };
  return {
    title: part('b-calisma'),
    body: [part('sonuc', { k: p.k, x: q[0], y: q[1], n: ops(p) }), part(`sonuc-${p.yontem}`, { m: p.k - 1, b: bitsOf(p.k).length })],
  };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const visited = new Set([1, ...shown.map((x) => x.to)]);
  // Katlar iki satırda: P ile 9P, 10P ile 18P.
  const cellOf = (i: number): MemCell => {
    const pt = nth(i)!;
    const seen = visited.has(i);
    const mark: Mark = done && i === p.k ? 'ok' : cur?.to === i ? 'new' : null;
    return { w: 1, text: seen ? show(pt) : `${i}P`, owner: seen ? (i === 1 ? 2 : done && i === p.k ? 3 : 1) : null, mark };
  };
  const rowOf = (from: number) => Array.from({ length: 9 }, (_, j) => cellOf(from + j));
  const recent = shown.slice(-3);
  const opText = (x: Step): string => (x.op === 'katla' ? `2 × ${x.from}P` : `${x.from}P + P`);
  const doubles = shown.filter((x) => x.op === 'katla').length;

  return {
    owners: ['0', 'kat', 'taban', 'hedef'],
    addr: {
      title: { key: 'egri.baslik' },
      op: cur ? opText(cur) : { key: 'egri.bekliyor', vars: { k: p.k } },
      fields: cur
        ? [
            { name: 'Q', value: show(nth(cur.from)!), tone: 0 },
            { name: { key: 'egri.islem' }, value: cur.op === 'katla' ? '× 2' : '+ P', tone: 1 },
            { name: { key: 'egri.sonucAlan' }, value: show(nth(cur.to)!), tone: 2 },
          ]
        : [
            { name: 'P', value: show(BASE), tone: 0 },
            { name: 'k', value: String(p.k), tone: 1 },
          ],
      result: cur === null ? null : `${cur.to}P = ${show(nth(cur.to)!)}`,
      mark: cur === null ? null : done ? 'ok' : 'new',
    },
    mmu: {
      title: { key: 'egri.tablo' },
      cols: [{ key: 'egri.islem' }, { key: 'egri.kat' }, { key: 'egri.nokta' }],
      rows: recent.map((x): Txt[] => [opText(x), `${x.to}P`, show(nth(x.to)!)]),
      hit: cur === null ? null : recent.length - 1,
      mark: cur === null ? null : done ? 'ok' : 'new',
      note: { key: 'egri.not' },
    },
    memory: {
      title: { key: 'egri.bellek', vars: { n: ORDER } },
      rows: [
        { label: 'P-9P', cells: rowOf(1) },
        { label: '10P-18P', cells: rowOf(10) },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x, i) => ({ text: `${x.to}P`, mark: done && i === s.length - 1 ? 'ok' : x.op === 'katla' ? 'new' : null })),
      stats: k === 0 ? [] : [{ key: 'egri.sayac', vars: { n: k, d: doubles, t: k - doubles } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.op === 'katla' ? 'egri.evKatla' : 'egri.evTopla', vars: { i: cur.from, j: cur.to, x: nth(cur.to)![0], y: nth(cur.to)![1] } },
    summary: done ? { key: 'egri.bitti', vars: { k: p.k, x: nth(p.k)![0], y: nth(p.k)![1], n: ops(p) } } : null,
    done,
  };
}

export const cellFor = (p: Params): Said => ({ key: 'islem', vars: { n: ops(p) } });

export const egriDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yontem', options: METHODS },
    { key: 'k', options: SCALARS },
  ],
  cell: cellFor,
};
