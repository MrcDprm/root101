import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// DMZ ve ağ bölümleme: şirketin internete açık web sunucusu bir açıkla ele geçirilir ve saldırgan oradan içerideki
// personel bilgisayarına ve veritabanı sunucusuna uzanmaya çalışır. Düz ağda web sunucusu ile içerisi arasında duvar
// yoktur. DMZ'de web sunucusu ayrı bir bölgededir ve iç ağa geçen her bağlantı ikinci bir duvardan geçer; o duvarın
// kuralı geniş ya da dar olabilir.

export const LAYOUTS = ['duz', 'dmz'] as const;
export type Layout = (typeof LAYOUTS)[number];
export const RULES = ['genis', 'dar'] as const;
export type InnerRule = (typeof RULES)[number];
export type Params = { readonly yapi: Layout; readonly kural: InnerRule };
export const ALL_PARAMS: readonly Params[] = LAYOUTS.flatMap((yapi) => RULES.map((kural) => ({ yapi, kural })));

export const PC = '10.0.0.15';
export const DB = '10.0.0.20';
export const webOf = (p: Params) => (p.yapi === 'dmz' ? '172.16.0.10' : '10.0.0.10');

export type Target = 'web' | 'pc' | 'db';
export type Kind = 'giris' | 'sizma' | 'yanal';
export interface Attempt {
  readonly kind: Kind;
  readonly target: Target;
  readonly port: number;
}
export const ATTEMPTS: readonly Attempt[] = [
  { kind: 'giris', target: 'web', port: 443 },
  { kind: 'sizma', target: 'web', port: 443 },
  { kind: 'yanal', target: 'pc', port: 445 },
  { kind: 'yanal', target: 'db', port: 22 },
  { kind: 'yanal', target: 'db', port: 5432 },
];
export const addressOf = (t: Target, p: Params) => (t === 'web' ? webOf(p) : t === 'pc' ? PC : DB);

// Duvarın kural satırları: dış duvar her yapıda aynı; DMZ'de iç duvarın kuralları da eklenir.
export type RuleRow = 'webIzin' | 'disRed' | 'duvarYok' | 'icIzin' | 'dbIzin' | 'icRed';
export const rowsOf = (p: Params): readonly RuleRow[] =>
  p.yapi === 'duz' ? ['webIzin', 'disRed', 'duvarYok'] : p.kural === 'genis' ? ['webIzin', 'disRed', 'icIzin'] : ['webIzin', 'disRed', 'dbIzin', 'icRed'];

export interface Step {
  readonly attempt: Attempt;
  readonly reached: boolean;
  // Karar veren kural satırı.
  readonly row: number;
}
export function simulate(p: Params): Step[] {
  const rows = rowsOf(p);
  return ATTEMPTS.map((a): Step => {
    if (a.kind !== 'yanal') return { attempt: a, reached: true, row: rows.indexOf('webIzin') };
    if (p.yapi === 'duz') return { attempt: a, reached: true, row: rows.indexOf('duvarYok') };
    if (p.kural === 'genis') return { attempt: a, reached: true, row: rows.indexOf('icIzin') };
    const ok = a.target === 'db' && a.port === 5432;
    return { attempt: a, reached: ok, row: rows.indexOf(ok ? 'dbIzin' : 'icRed') };
  });
}
// Saldırganın web sunucusundan ulaştığı iç hizmetler.
export const reachedInside = (p: Params) => simulate(p).filter((x) => x.attempt.kind === 'yanal' && x.reached);
export type Outcome = 'hepsi' | 'yalniz';
export const outcomeOf = (p: Params): Outcome => (reachedInside(p).length === 1 ? 'yalniz' : 'hepsi');

const P = (yapi: Layout, kural: InnerRule): Params => ({ yapi, kural });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('duz', 'genis') },
  { id: 'duz', show: 'calisma', p: P('duz', 'genis') },
  { id: 'genis', show: 'calisma', p: P('dmz', 'genis') },
  { id: 'dar', show: 'calisma', p: P('dmz', 'dar') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ w: webOf(p), c: PC, d: DB, n: reachedInside(p).length });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir'), part(`hazir-${p.yapi}`, v), part(`hazir-${p.kural}`)] };
  return { title: part('b-calisma'), body: [part(p.yapi === 'duz' ? 'sonuc-duz' : `sonuc-dmz-${p.kural}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// İnternetten web isteği yeşil, sunucunun ele geçmesi kırmızı; içeride ulaşılan hizmet kırmızı, kapalı kalan yeşil.
export const markOf = (x: Step): Mark => (x.attempt.kind === 'giris' ? 'ok' : x.attempt.kind === 'sizma' ? 'trap' : x.reached ? 'trap' : 'ok');

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const shown = s.slice(0, k);
  const curMark = cur === null ? null : markOf(cur);
  const rows = rowsOf(p);

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'dmz.baslik' };
    if (cur === null) return { title, op: { key: 'dmz.bekliyor' }, fields: [field('web', webOf(p), 0)], result: null, mark: null };
    const a = cur.attempt;
    const result = a.kind === 'giris' ? 'gecti' : a.kind === 'sizma' ? 'sizdi' : !cur.reached ? 'red' : p.yapi === 'duz' ? 'duvarsiz' : 'izin';
    return {
      title,
      op: { key: `dmz.op.${a.kind}.${a.target}`, vars: { p: a.port } },
      fields: [field({ key: 'dmz.hedef' }, addressOf(a.target, p), 0)],
      result: { key: `dmz.sonuc.${result}` },
      mark: curMark,
    };
  };

  const ruleRows: Txt[][] = rows.map((r) => [{ key: `dmz.kural.${r}.kaynak` }, { key: `dmz.kural.${r}.hedef` }, { key: `dmz.kural.${r}.eylem` }]);

  // Her makinenin satırı: bölgesi ve saldırının o makinedeki sonucu.
  const zone = (t: Target): MemCell => {
    const z = t === 'web' && p.yapi === 'dmz' ? 'dmz' : 'ic';
    return { w: 1, text: { key: `dmz.bolge.${z}` }, owner: z === 'dmz' ? 2 : 1, mark: null };
  };
  const status = (t: Target, port: number, w: number): MemCell => {
    const x = shown.find((y) => y.attempt.kind !== 'giris' && y.attempt.target === t && y.attempt.port === port);
    if (x === undefined) return { w, text: '', owner: null, mark: null };
    const key = x.attempt.kind === 'sizma' ? 'elegecti' : x.reached ? 'acik' : 'kapali';
    return { w, text: { key: `dmz.durum.${key}`, vars: { p: port } }, owner: x.reached ? 3 : null, mark: markOf(x) };
  };

  const event = (): Txt | null => {
    if (cur === null) return null;
    const a = cur.attempt;
    if (a.kind !== 'yanal') return { key: `dmz.ev.${a.kind}`, vars: { w: webOf(p) } };
    return { key: `dmz.ev.${cur.reached ? (p.yapi === 'duz' ? 'duvarsiz' : 'izin') : 'red'}.${a.target}`, vars: { p: a.port } };
  };

  return {
    owners: ['0', 'ic', 'dmz', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'dmz.tablo' },
      cols: [{ key: 'dmz.kaynak' }, { key: 'dmz.hedef' }, { key: 'dmz.eylem' }],
      rows: ruleRows,
      hit: cur === null ? null : cur.row,
      mark: curMark,
      note: cur === null ? null : { key: `dmz.not.${p.yapi}` },
    },
    memory: {
      title: { key: 'dmz.bellek' },
      rows: [
        { label: 'web', cells: [zone('web'), status('web', 443, 2)] },
        { label: 'PC', cells: [zone('pc'), status('pc', 445, 2)] },
        { label: 'DB', cells: [zone('db'), status('db', 22, 1), status('db', 5432, 1)] },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map((x) => ({ text: x.attempt.kind === 'sizma' ? { key: 'dmz.chip' } : `:${x.attempt.port}`, mark: markOf(x) })),
      stats: k === 0 ? [] : [{ key: 'dmz.sayac', vars: { n: shown.filter((x) => x.attempt.kind === 'yanal' && x.reached).length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `dmz.bitti.${outcomeOf(p)}`, vars: { n: reachedInside(p).length } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const dmzDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yapi', options: LAYOUTS },
    { key: 'kural', options: RULES },
  ],
  cell: cellOf,
};
