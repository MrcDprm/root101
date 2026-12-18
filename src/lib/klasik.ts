import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Klasik şifreler: Sezar şifresi her harfi alfabede aynı sayıda kaydırır; anahtar tek harftir, D üç kaydırma demektir.
// Vigenère şifresi anahtar kelimeyi metnin altına tekrar tekrar yazar ve her harfi altındaki anahtar harfi kadar
// kaydırır. Sezar'da aynı düz harf hep aynı şifreli harfe gider ve harf sıklıkları olduğu gibi kalır. Vigenère'de aynı
// harf farklı harflere gidebilir; ama iki tekrarın arası anahtar uzunluğunun katıysa yine aynı harfe gider.

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const KEYS = ['D', 'KOD', 'LIMON'] as const;
export type Key = (typeof KEYS)[number];
export const TEXTS = ['SALDIRIONDA', 'ANANAS'] as const;
export type Text = (typeof TEXTS)[number];
export type Params = { readonly anahtar: Key; readonly metin: Text };
export const ALL_PARAMS: readonly Params[] = KEYS.flatMap((anahtar) => TEXTS.map((metin) => ({ anahtar, metin })));

export const shiftOf = (letter: string) => ALPHABET.indexOf(letter);
export const shifted = (letter: string, s: number) => ALPHABET[(shiftOf(letter) + s) % 26]!;

export interface Step {
  readonly i: number;
  readonly p: string;
  readonly k: string;
  readonly s: number;
  readonly c: string;
  // Bu düz harf daha önce geçti ve yine aynı şifreli harfe gitti: sıklık bilgisi sızar.
  readonly leak: boolean;
}
export function simulate(p: Params): Step[] {
  const out: Step[] = [];
  [...p.metin].forEach((letter, i) => {
    const k = p.anahtar[i % p.anahtar.length]!;
    const s = shiftOf(k);
    const c = shifted(letter, s);
    const leak = out.some((x) => x.p === letter && x.c === c);
    out.push({ i, p: letter, k, s, c, leak });
  });
  return out;
}
export const cipherOf = (p: Params) => simulate(p).map((s) => s.c).join('');
export const leaksOf = (p: Params) => simulate(p).filter((s) => s.leak).length;
export const isCaesar = (k: Key) => k.length === 1;

const P = (anahtar: Key, metin: Text): Params => ({ anahtar, metin });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('D', 'SALDIRIONDA') },
  { id: 'sezar', show: 'calisma', p: P('D', 'SALDIRIONDA') },
  { id: 'tekrar', show: 'calisma', p: P('D', 'ANANAS') },
  { id: 'vigenere', show: 'calisma', p: P('KOD', 'ANANAS') },
  { id: 'aralik', show: 'calisma', p: P('KOD', 'SALDIRIONDA') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const k = p.anahtar;
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', { m: p.metin, k }), part(isCaesar(k) ? 'hazir-sezar' : 'hazir-vigenere', { k, n: k.length, s: shiftOf(k[0]!) })] };
  const t = leaksOf(p);
  return { title: part('b-calisma'), body: [part('sonuc', { m: p.metin, c: cipherOf(p) }), t > 0 ? part('sonuc-tekrar', { t }) : part('sonuc-yok')] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const leaks = shown.filter((x) => x.leak).length;
  const mark = cur === null ? null : cur.leak ? 'miss' : 'ok';
  const at = (i: number) => (cur !== null && cur.i === i ? 'new' : null);
  const letters = [...new Set(p.anahtar)];

  return {
    owners: ['0', 'duz', 'anahtar', 'sifreli'],
    addr: {
      title: { key: 'klasik.baslik' },
      op: cur ? { key: 'klasik.harf', vars: { i: cur.i + 1, n: s.length } } : { key: 'klasik.bekliyor', vars: { m: p.metin } },
      fields: cur
        ? [
            { name: { key: 'klasik.duz' }, value: cur.p, tone: 0 },
            { name: { key: 'klasik.kaydirma' }, value: `${cur.k} +${cur.s}`, tone: 1 },
            { name: { key: 'klasik.sifreli' }, value: cur.c, tone: 2 },
          ]
        : [{ name: { key: 'klasik.anahtar' }, value: p.anahtar, tone: 1 }],
      result: cur === null ? null : { key: cur.leak ? 'klasik.sonucTekrar' : 'klasik.sonuc', vars: { p: cur.p, s: cur.s, c: cur.c } },
      mark,
    },
    mmu: {
      title: { key: 'klasik.tablo', vars: { k: p.anahtar } },
      cols: [{ key: 'klasik.harfSutun' }, { key: 'klasik.kaydirmaSutun' }, { key: 'klasik.ornek' }],
      rows: letters.map((x): Txt[] => [x, `+${shiftOf(x)}`, `A → ${shifted('A', shiftOf(x))}`]),
      hit: cur ? letters.indexOf(cur.k) : null,
      mark,
      note: null,
    },
    memory: {
      title: { key: 'klasik.bellek' },
      rows: [
        { label: { key: 'klasik.duz' }, cells: s.map((x): MemCell => ({ w: 1, text: x.p, owner: 1, mark: at(x.i) })) },
        { label: { key: 'klasik.anahtar' }, cells: s.map((x): MemCell => ({ w: 1, text: x.k, owner: 2, mark: at(x.i) })) },
        {
          label: { key: 'klasik.sifreli' },
          cells: s.map((x): MemCell => (x.i < k ? { w: 1, text: x.c, owner: 3, mark: x.leak ? 'miss' : x.i === k - 1 ? 'ok' : null } : { w: 1, text: '', owner: null, mark: null })),
        },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({ text: x.c, mark: x.leak ? 'miss' : 'ok' })),
      stats: k === 0 ? [] : [{ key: 'klasik.sayac', vars: { t: leaks } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.leak ? 'klasik.evTekrar' : 'klasik.ev', vars: { p: cur.p, k: cur.k, c: cur.c } },
    summary: done ? { key: 'klasik.bitti', vars: { c: cipherOf(p) } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: 'sifreli', vars: { c: cipherOf(p) } });

export const klasikDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'anahtar', options: KEYS },
    { key: 'metin', options: TEXTS },
  ],
  cell: cellOf,
};
