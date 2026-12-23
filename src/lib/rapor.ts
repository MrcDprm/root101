import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Rapor yapısı. Aynı dört bölüm üç düzende basılır; okuyan kişi baştan başlar ve aradığı bölüme varana kadar okur.
// Herkesin ayırabildiği sayfa sayısı farklıdır. İçindekiler varsa önce bir sayfa ona bakılır, sonra doğrudan bölüme
// gidilir. Aranan bölümün sonuna gelmeden sayfa payı biterse okuyan raporu bırakır.

export const SECTIONS = ['ozet', 'kapsam', 'bulgular', 'ekler'] as const;
export type Section = (typeof SECTIONS)[number];
export const PAGES: Record<Section, number> = { ozet: 2, kapsam: 3, bulgular: 40, ekler: 15 };
export const LAYOUTS = ['bulgu', 'ozet', 'dizin'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const READERS = ['yonetici', 'denetci', 'gelistirici'] as const;
export type Reader = (typeof READERS)[number];
export type Params = { readonly okuyan: Reader; readonly duzen: Layout };
export const ALL_PARAMS: readonly Params[] = READERS.flatMap((okuyan) => LAYOUTS.map((duzen) => ({ okuyan, duzen })));

export const ORDER: Record<Layout, readonly Section[]> = { bulgu: ['bulgular', 'ekler', 'kapsam', 'ozet'], ozet: ['ozet', 'kapsam', 'bulgular', 'ekler'], dizin: ['bulgular', 'ekler', 'kapsam', 'ozet'] };
export const WANTS: Record<Reader, Section> = { yonetici: 'ozet', denetci: 'kapsam', gelistirici: 'bulgular' };
export const BUDGET: Record<Reader, number> = { yonetici: 5, denetci: 10, gelistirici: 60 };
export const INDEX_PAGES = 1;
export const TOTAL = Object.values(PAGES).reduce((a, b) => a + b, 0);
// İçindekiler de basılan bir sayfadır.
export const totalOf = (p: Params) => TOTAL + (p.duzen === 'dizin' ? INDEX_PAGES : 0);

export interface Step {
  readonly kind: 'dizin' | 'oku' | 'sonuc';
  readonly section: Section | null;
  // Bu adımdan sonra çevrilen toplam sayfa; pay biterse orada kalır.
  readonly read: number;
  readonly found: boolean;
}
export function simulate(p: Params): Step[] {
  const want = WANTS[p.okuyan];
  const budget = BUDGET[p.okuyan];
  const steps: Step[] = [];
  let read = 0;
  if (p.duzen === 'dizin') {
    read = INDEX_PAGES;
    steps.push({ kind: 'dizin', section: null, read, found: false });
  }
  const path = p.duzen === 'dizin' ? [want] : ORDER[p.duzen].slice(0, ORDER[p.duzen].indexOf(want) + 1);
  for (const section of path) {
    const enough = read + PAGES[section] <= budget;
    read = Math.min(budget, read + PAGES[section]);
    steps.push({ kind: 'oku', section, read, found: enough && section === want });
    if (!enough) break;
  }
  return [...steps, { kind: 'sonuc', section: null, read, found: steps.at(-1)!.found }];
}
export type Outcome = 'buldu' | 'birakti';
export const outcomeOf = (p: Params): Outcome => (simulate(p).at(-1)!.found ? 'buldu' : 'birakti');

const P = (okuyan: Reader, duzen: Layout): Params => ({ okuyan, duzen });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yonetici', 'bulgu') },
  { id: 'bulgu', show: 'calisma', p: P('yonetici', 'bulgu') },
  { id: 'ozet', show: 'calisma', p: P('yonetici', 'ozet') },
  { id: 'gelistirici', show: 'calisma', p: P('gelistirici', 'ozet') },
  { id: 'dizin', show: 'calisma', p: P('denetci', 'dizin') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ b: BUDGET[p.okuyan], r: simulate(p).at(-1)!.read, t: TOTAL, o: PAGES.ozet, k: PAGES.kapsam, f: PAGES.bulgular, e: PAGES.ekler });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.duzen}`), part(`hazir-${p.okuyan}`, v)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.okuyan}-${p.duzen}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Aranan bölüm bulununca yeşil, sayfa payı biterse kırmızı; aranmayan bölüm renksiz. Pay son okuma adımında biter.
export const markAt = (s: readonly Step[], i: number): Mark => (s[i]!.found ? 'ok' : s[i]!.kind === 'sonuc' || (i === s.length - 2 && !s.at(-1)!.found) ? 'trap' : null);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const curMark = cur === null ? null : (markAt(s, k - 1) ?? 'new');
  const budget = BUDGET[p.okuyan];
  const read = cur?.read ?? 0;
  const o = outcomeOf(p);
  const failing = cur !== null && curMark === 'trap';

  const f = (name: string, value: string, tone: 0 | 1 | 2) => ({ name: { key: `rapor.alan.${name}` }, value, tone });
  const addr: MemFrame['addr'] = {
    title: { key: `rapor.kisi.${p.okuyan}` },
    op: cur === null ? { key: 'rapor.bekliyor' } : { key: cur.kind === 'oku' ? `rapor.op.${cur.section!}` : `rapor.op.${cur.kind}` },
    fields: [f('okunan', `${read}`, 0), f('pay', `${budget}`, 2)],
    result: cur === null ? null : { key: cur.kind === 'dizin' ? 'rapor.sonuc.dizin' : cur.found ? 'rapor.sonuc.buldu' : failing ? 'rapor.sonuc.birakti' : 'rapor.sonuc.degil' },
    mark: curMark,
  };

  const touched = (x: Section) => s.slice(0, k).findIndex((y) => y.section === x);
  const layout = ORDER[p.duzen];
  const cells: MemCell[] = layout.map((x) => {
    const i = touched(x);
    // Genişlik sayfa sayısıyla orantılı değil; iki sayfalık özetin adı okunabilsin diye hepsi eşittir.
    return { w: 1, text: { key: `rapor.bolum.${x}` }, owner: i >= 0 ? 2 : 1, mark: i >= 0 && (i === k - 1 || done) ? markAt(s, i) : null };
  });

  // İçindekiler varsa raporun en başında durur; ilk adımda ona bakılır.
  const withIndex = (index: MemCell, rest: readonly MemCell[]) => (p.duzen === 'dizin' ? [index, ...rest] : rest);

  return {
    owners: ['0', 'bolum', 'okunan', 'okuyan'],
    addr,
    mmu: {
      title: { key: 'rapor.tablo' },
      cols: [{ key: 'rapor.okuyanAd' }, { key: 'rapor.arar' }, { key: 'rapor.pay' }],
      rows: READERS.map((r): Txt[] => [{ key: `rapor.kisa.${r}` }, { key: `rapor.bolum.${WANTS[r]}` }, `${BUDGET[r]}`]),
      hit: cur === null ? null : READERS.indexOf(p.okuyan),
      mark: cur === null ? null : curMark,
      note: cur === null ? null : { key: `rapor.not.${p.duzen}` },
    },
    memory: {
      title: { key: 'rapor.bellek' },
      rows: [
        { label: { key: 'rapor.bolumAd' }, cells: withIndex({ w: 1, text: { key: 'rapor.chip.dizin' }, owner: k >= 1 ? 2 : 1, mark: k === 1 ? 'new' : null }, cells) },
        { label: { key: 'rapor.sayfa' }, cells: withIndex({ w: 1, text: `${INDEX_PAGES}`, owner: null, mark: null }, layout.map((x) => ({ w: 1, text: `${PAGES[x]}`, owner: null, mark: null }))) },
        { label: { key: 'rapor.pay' }, cells: [{ w: 1, text: { key: 'rapor.kullanilan', vars: { r: read, b: budget } }, owner: cur === null ? null : 3, mark: failing ? 'trap' : null }] },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x, i) => ({ text: { key: x.kind === 'oku' ? `rapor.bolum.${x.section!}` : `rapor.chip.${x.kind}` }, mark: markAt(s, i) })),
      stats: cur === null ? [] : [{ key: 'rapor.sayac', vars: { r: read, t: totalOf(p) } }],
    },
    time: k,
    event: cur === null ? null : { key: cur.kind === 'dizin' ? 'rapor.ev.dizin' : cur.kind === 'sonuc' ? `rapor.ev.sonuc.${p.okuyan}.${o}` : cur.found ? 'rapor.ev.buldu' : failing ? 'rapor.ev.bitti' : 'rapor.ev.degil', vars: { r: read, b: budget } },
    summary: done ? { key: `rapor.bitti.${o}`, vars: { r: read } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p), vars: { r: simulate(p).at(-1)!.read } });

export const raporDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'okuyan', options: READERS },
    { key: 'duzen', options: LAYOUTS },
  ],
  cell: cellOf,
};
