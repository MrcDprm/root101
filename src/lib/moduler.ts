import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Modüler aritmetik: sayılar n'ye bölümden kalanlarıyla, 0 ile n - 1 arasında tutulur. Benzetim g tabanının
// kuvvetlerini sırayla hesaplar: her adımda önceki kalan g ile çarpılır ve n'ye bölümden kalan alınır. Asal modülde
// kuvvetler n - 1. adımda 1'e döner, Fermat'nın küçük teoremi; g bütün kalanları dolaşıyorsa üreteçtir. Bileşik
// modülde g ile n'nin ortak böleni varsa kuvvet hiç 1 olmaz, yani g'nin tersi yoktur.

export const MODULI = [11, 15] as const;
export type Modulus = (typeof MODULI)[number];
export const BASES = [2, 3] as const;
export type Base = (typeof BASES)[number];
export type Params = { readonly modul: Modulus; readonly taban: Base };
export const ALL_PARAMS: readonly Params[] = MODULI.flatMap((modul) => BASES.map((taban) => ({ modul, taban })));

export const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
// Modüler ters: a × x mod n = 1 olan x; yoksa null.
export function inverse(a: number, n: number): number | null {
  for (let x = 1; x < n; x++) if ((a * x) % n === 1) return x;
  return null;
}

export interface Step {
  readonly k: number;
  // Önceki kalan, çarpım ve yeni kalan.
  readonly prev: number;
  readonly product: number;
  readonly r: number;
}
// Kuvvetler g^1'den g^(n-1)'e kadar.
export function simulate(p: Params): Step[] {
  const out: Step[] = [];
  let prev = 1;
  for (let k = 1; k < p.modul; k++) {
    const product = prev * p.taban;
    out.push({ k, prev, product, r: product % p.modul });
    prev = product % p.modul;
  }
  return out;
}
// Kuvvetin ilk kez 1'e döndüğü adım: g'nin mertebesi; hiç dönmezse null.
export const orderOf = (p: Params) => simulate(p).find((s) => s.r === 1)?.k ?? null;
export const residues = (p: Params) => simulate(p).map((s) => s.r);
export const distinct = (p: Params) => new Set(residues(p)).size;
// Üreteç bütün sıfır olmayan kalanları dolaşır; alt grupta kuvvet 1'e döner ama kalanların bir kısmını görür; ortak
// bölen varsa kuvvet 1'e hiç dönmez.
export type Outcome = 'uretec' | 'alt' | 'donmez';
export function outcomeOf(p: Params): Outcome {
  if (orderOf(p) === null) return 'donmez';
  return distinct(p) === p.modul - 1 ? 'uretec' : 'alt';
}

const P = (modul: Modulus, taban: Base): Params => ({ modul, taban });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P(11, 2) },
  { id: 'uretec', show: 'calisma', p: P(11, 2) },
  { id: 'alt', show: 'calisma', p: P(11, 3) },
  { id: 'bilesik', show: 'calisma', p: P(15, 2) },
  { id: 'ortak', show: 'calisma', p: P(15, 3) },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const g = p.taban;
  const n = p.modul;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { g, n, s: n - 1 }), part(gcd(g, n) === 1 ? 'hazir-ortaksiz' : 'hazir-ortak', { g, n, d: gcd(g, n) })] };
  const o = outcomeOf(p);
  const body = [part('sonuc', { g, n, r: residues(p).join(', ') })];
  if (o === 'donmez') body.push(part('sonuc-donmez', { g, n, d: gcd(g, n) }));
  else {
    body.push(part(o === 'uretec' ? 'sonuc-uretec' : 'sonuc-alt', { k: orderOf(p)!, d: distinct(p), s: n - 1, g, n }));
    body.push(part('sonuc-ters', { g, n, t: inverse(g, n)! }));
  }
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
  const n = p.modul;
  const g = p.taban;
  // Her kalanın ilk göründüğü kuvvet.
  const firstAt = new Map<number, number>();
  for (const x of shown) if (!firstAt.has(x.r)) firstAt.set(x.r, x.k);
  const values = Array.from({ length: n - 1 }, (_, i) => i + 1);
  const residueRow: MemCell[] = values.map((v) => ({
    w: 1,
    text: String(v),
    owner: firstAt.has(v) ? (v === 1 ? 2 : 1) : null,
    mark: cur?.r === v ? (v === 1 ? 'ok' : cur.k > firstAt.get(v)! ? 'miss' : 'new') : null,
  }));
  const powerRow: MemCell[] = values.map((v) => ({ w: 1, text: firstAt.has(v) ? String(firstAt.get(v)) : '', owner: firstAt.has(v) ? 3 : null, mark: null }));
  const recent = shown.slice(-3);
  const back = cur !== null && cur.k > firstAt.get(cur.r)!;

  return {
    owners: ['0', 'kalan', 'bir', 'kuvvet'],
    addr: {
      title: { key: 'moduler.baslik' },
      op: cur ? { key: 'moduler.kuvvet', vars: { g, k: cur.k, n } } : { key: 'moduler.bekliyor', vars: { g, n } },
      fields: cur
        ? [
            { name: { key: 'moduler.onceki' }, value: String(cur.prev), tone: 0 },
            { name: { key: 'moduler.carpim' }, value: String(cur.product), tone: 1 },
            { name: { key: 'moduler.kalan' }, value: String(cur.r), tone: 2 },
          ]
        : [
            { name: { key: 'moduler.taban' }, value: String(g), tone: 0 },
            { name: { key: 'moduler.modul' }, value: String(n), tone: 2 },
          ],
      result: cur === null ? null : { key: 'moduler.sonuc', vars: { g, k: cur.k, r: cur.r, n } },
      mark: cur === null ? null : cur.r === 1 ? 'ok' : back ? 'miss' : 'new',
    },
    mmu: {
      title: { key: 'moduler.tablo', vars: { n } },
      cols: ['k', { key: 'moduler.carpimSutun', vars: { g } }, { key: 'moduler.kalanSutun' }],
      rows: recent.map((x): Txt[] => [String(x.k), `${x.prev} × ${g} = ${x.product}`, String(x.r)]),
      hit: cur === null ? null : recent.length - 1,
      mark: cur === null ? null : cur.r === 1 ? 'ok' : back ? 'miss' : 'new',
      note: cur === null ? null : { key: gcd(g, n) === 1 ? 'moduler.notOrtaksiz' : 'moduler.notOrtak', vars: { g, n, d: gcd(g, n) } },
    },
    memory: {
      title: { key: 'moduler.bellek', vars: { m: n - 1 } },
      rows: [
        { label: { key: 'moduler.kalanSatir' }, cells: residueRow },
        { label: { key: 'moduler.kuvvetSatir' }, cells: powerRow },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({ text: String(x.r), mark: x.r === 1 ? 'ok' : x.k > firstAt.get(x.r)! ? 'miss' : null })),
      stats: k === 0 ? [] : [{ key: 'moduler.sayac', vars: { d: firstAt.size, s: n - 1 } }],
    },
    time: k,
    event:
      cur === null
        ? null
        : cur.r === 1
          ? { key: 'moduler.evBir', vars: { g, k: cur.k } }
          : back
            ? { key: 'moduler.evTekrar', vars: { r: cur.r, j: firstAt.get(cur.r)! } }
            : { key: 'moduler.ev', vars: { a: cur.prev, g, x: cur.product, n, r: cur.r } },
    summary: done ? { key: `moduler.bitti.${outcomeOf(p)}`, vars: { k: orderOf(p) ?? 0, d: distinct(p), s: n - 1, g, n } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => (outcomeOf(p) === 'donmez' ? { key: 'donmez' } : { key: outcomeOf(p), vars: { k: orderOf(p)! } });

export const modulerDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'modul', options: MODULI },
    { key: 'taban', options: BASES },
  ],
  cell: cellOf,
};
