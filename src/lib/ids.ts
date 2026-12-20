import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';

// Saldırı tespit ve önleme: web sunucusuna iki normal ürün sorgusu ve bir SQL enjeksiyonu gelir. Sistem her isteği imza
// listesindeki desenlerle karşılaştırır. IDS trafiğin bir kopyasına bakar; eşleşen istek için alarm yazar ama istek
// sunucuya yine ulaşır. IPS trafiğin yolunda durur ve eşleşen isteği düşürür. Saldırının yazılışı değiştirilirse anlamı
// aynı kalır ama hiçbir imzaya uymaz; iki sistem de onu görmeden geçirir.

export const MODES = ['ids', 'ips'] as const;
export type Mode = (typeof MODES)[number];
export const FORMS = ['bilinen', 'degistirilmis'] as const;
export type Form = (typeof FORMS)[number];
export type Params = { readonly kip: Mode; readonly istek: Form };
export const ALL_PARAMS: readonly Params[] = MODES.flatMap((kip) => FORMS.map((istek) => ({ kip, istek })));

// Ürün tablosundaki satır sayısı; enjeksiyon hepsini döndürür.
export const PRODUCTS = 40;
export const PAYLOAD: Record<Form, string> = { bilinen: "7' OR 1=1--", degistirilmis: "7' OR 2>1--" };
export interface Signature {
  readonly sid: number;
  readonly pattern: string;
}
export const SIGNATURES: readonly Signature[] = [
  { sid: 1001, pattern: 'OR 1=1' },
  { sid: 1002, pattern: 'UNION SELECT' },
  { sid: 1003, pattern: '../' },
];

export interface Request {
  readonly id: string;
  readonly attack: boolean;
}
export const requestsOf = (p: Params): readonly Request[] => [
  { id: '7', attack: false },
  { id: '8', attack: false },
  { id: PAYLOAD[p.istek], attack: true },
];
export type Kind = 'istek' | 'yanit';
export interface Step {
  readonly kind: Kind;
  // İstek adımında isteğin sırası; yanıt adımında saldırının sırası.
  readonly i: number;
  // Eşleşen imzanın sırası; yoksa null.
  readonly sig: number | null;
  readonly reached: boolean;
}
export const matchOf = (id: string) => {
  const i = SIGNATURES.findIndex((s) => id.toUpperCase().includes(s.pattern));
  return i < 0 ? null : i;
};
export function simulate(p: Params): Step[] {
  const reqs = requestsOf(p);
  const steps = reqs.map((r, i): Step => {
    const sig = matchOf(r.id);
    return { kind: 'istek', i, sig, reached: sig === null || p.kip === 'ids' };
  });
  const attack = steps.at(-1)!;
  return [...steps, { kind: 'yanit', i: reqs.length - 1, sig: attack.sig, reached: attack.reached }];
}
// Veritabanının saldırıya döndürdüğü satır sayısı; istek ulaşmadıysa 0.
export const leaked = (p: Params) => (simulate(p).at(-1)!.reached ? PRODUCTS : 0);
export type Outcome = 'alarm' | 'engel' | 'kacti';
export function outcomeOf(p: Params): Outcome {
  const a = simulate(p).at(-1)!;
  return a.sig === null ? 'kacti' : a.reached ? 'alarm' : 'engel';
}

const P = (kip: Mode, istek: Form): Params => ({ kip, istek });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ids', 'bilinen') },
  { id: 'ids', show: 'calisma', p: P('ids', 'bilinen') },
  { id: 'ips', show: 'calisma', p: P('ips', 'bilinen') },
  { id: 'kacti', show: 'calisma', p: P('ips', 'degistirilmis') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ t: PRODUCTS, q: PAYLOAD[p.istek], s: SIGNATURES[0]!.sid });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir'), part(`hazir-${p.kip}`), part(`hazir-${p.istek}`, v)] };
  const o = outcomeOf(p);
  return { title: part('b-calisma'), body: [part(o === 'kacti' ? 'sonuc-kacti' : `sonuc-${o}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Normal istek ve engellenen saldırı yeşil; alarm yazılıp sunucuya ulaşan saldırı sarı, görülmeden geçen kırmızı.
export const markOf = (x: Step, p: Params): Mark => {
  if (!requestsOf(p)[x.i]!.attack) return 'ok';
  return x.sig === null ? 'trap' : x.reached ? 'miss' : 'ok';
};

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const reqs = requestsOf(p);
  const seen = s.slice(0, k).filter((x) => x.kind === 'istek');
  const label = (r: Request): Txt => (r.attack ? { key: 'ids.saldiri' } : `?id=${r.id}`);
  const owner = (r: Request) => (r.attack ? 3 : 1);
  const curMark = cur === null ? null : markOf(cur, p);

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'ids.baslik' };
    if (cur === null) return { title, op: { key: 'ids.bekliyor' }, fields: [field({ key: 'ids.kip' }, p.kip.toUpperCase(), 0)], result: null, mark: null };
    if (cur.kind === 'yanit') {
      const n = cur.reached ? PRODUCTS : 0;
      return { title, op: { key: 'ids.opYanit' }, fields: [field({ key: 'ids.donen' }, String(n), 0)], result: { key: cur.reached ? 'ids.sonuc.sizdi' : 'ids.sonuc.gormedi' }, mark: curMark };
    }
    const r = reqs[cur.i]!;
    const result = cur.sig === null ? 'gecti' : cur.reached ? 'alarm' : 'engel';
    return {
      title,
      op: `?id=${r.id}`,
      fields: [field({ key: 'ids.imza' }, cur.sig === null ? '-' : String(SIGNATURES[cur.sig]!.sid), 0)],
      result: { key: `ids.sonuc.${result}` },
      mark: curMark,
    };
  };

  const empty: MemCell = { w: 1, text: '', owner: null, mark: null };
  const cells = (keep: (x: Step) => boolean, text: (x: Step) => Txt): MemCell[] =>
    reqs.map((r, i) => {
      const x = seen[i];
      if (x === undefined || !keep(x)) return empty;
      const m = markOf(x, p);
      return { w: 1, text: text(x), owner: owner(r), mark: x === cur || m !== 'ok' ? m : null };
    });

  const event = (): Txt | null => {
    if (cur === null) return null;
    if (cur.kind === 'yanit') return { key: cur.reached ? 'ids.ev.sizdi' : 'ids.ev.gormedi', vars: { t: PRODUCTS } };
    const r = reqs[cur.i]!;
    if (cur.sig === null) return { key: r.attack ? 'ids.ev.kacti' : 'ids.ev.normal', vars: { i: r.id } };
    return { key: `ids.ev.${p.kip}`, vars: { s: SIGNATURES[cur.sig]!.sid } };
  };

  return {
    owners: ['0', 'kullanici', 'sunucu', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'ids.tablo' },
      cols: ['sid', { key: 'ids.desen' }, { key: 'ids.eylem' }],
      rows: SIGNATURES.map((x): Txt[] => [String(x.sid), x.pattern, { key: `ids.eylemAdi.${p.kip}` }]),
      hit: cur === null || cur.sig === null ? null : cur.sig,
      mark: cur === null || cur.sig === null ? null : curMark,
      note: cur === null ? null : { key: `ids.not.${p.kip}` },
    },
    memory: {
      title: { key: 'ids.bellek' },
      rows: [
        { label: { key: 'ids.gelen' }, cells: reqs.map((r, i) => (i < seen.length ? { w: 1, text: label(r), owner: owner(r), mark: cur?.kind === 'istek' && i === cur.i ? 'new' : null } : empty)) },
        { label: { key: 'ids.sunucu' }, cells: cells((x) => x.reached, (x) => label(reqs[x.i]!)) },
        { label: { key: 'ids.alarm' }, cells: cells((x) => x.sig !== null, (x) => `sid ${SIGNATURES[x.sig!]!.sid}`) },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: x.kind === 'yanit' ? { key: 'ids.chip.yanit' } : reqs[x.i]!.attack ? { key: `ids.chip.${p.istek}` } : `id=${reqs[x.i]!.id}`, mark: markOf(x, p) })),
      stats: k === 0 ? [] : [{ key: 'ids.sayac', vars: { n: seen.filter((x) => x.sig !== null).length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `ids.bitti.${outcomeOf(p)}`, vars: { t: PRODUCTS } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const idsDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'kip', options: MODES },
    { key: 'istek', options: FORMS },
  ],
  cell: cellOf,
};
