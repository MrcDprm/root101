import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { oneDecimal, roundup, score, severityOf, W_CIA, type Severity, type Vector } from './cvss.ts';

// Risk derecelendirme. Üç bulgunun temel CVSS puanı bulgunun kendisini anlatır, bulunduğu yeri anlatmaz. Çevresel puan
// aynı formülü iki değişiklikle yeniden hesaplar: hedefe gerçekte nereden ulaşılabildiği ve oradaki verinin ne kadar
// önemli olduğu. Düzeltme sırası çevresel puana göre çıkar. Formül CVSS 3.1 belirtiminin 7.3 bölümündendir.

export const PLACES = ['canli', 'yalitik'] as const;
export type Place = (typeof PLACES)[number];
export const DATA = ['gercek', 'deneme'] as const;
export type Data = (typeof DATA)[number];
export type Params = { readonly sunucu: Place; readonly veri: Data };
export const ALL_PARAMS: readonly Params[] = PLACES.flatMap((sunucu) => DATA.map((veri) => ({ sunucu, veri })));

export const FINDINGS = ['sunucu', 'fatura', 'baslik'] as const;
export type Finding = (typeof FINDINGS)[number];
// Kapsamı değişen bulgularda çevresel puanın formülü başkadır; burada yalnız kapsamı değişmeyen bulgular vardır.
export type Unchanged = Vector & { readonly s: 'U' };
export const BASE: Record<Finding, Unchanged> = {
  sunucu: { av: 'N', ac: 'L', pr: 'N', ui: 'N', s: 'U', c: 'H', i: 'H', a: 'H' },
  fatura: { av: 'N', ac: 'L', pr: 'L', ui: 'N', s: 'U', c: 'H', i: 'N', a: 'N' },
  baslik: { av: 'N', ac: 'H', pr: 'N', ui: 'R', s: 'U', c: 'L', i: 'N', a: 'N' },
};
// Güvenlik gereksiniminin çarpanı: yüksek 1,5, orta 1, düşük 0,5.
export const REQ = { H: 1.5, M: 1, L: 0.5 } as const;
export type Req = keyof typeof REQ;
export function envScore(v: Unchanged, req: Req): number {
  const keep = (['c', 'i', 'a'] as const).reduce((x, m) => x * (1 - REQ[req] * W_CIA[v[m]]), 1);
  const impact = 6.42 * Math.min(1 - keep, 0.915);
  return impact <= 0 ? 0 : roundup(Math.min(impact + score(v).exploitability, 10));
}
// Yalıtık sunucuya yalnız komşu ağdan ulaşılır ve üstünde önemli bir şey yoktur. Veri kolu yalnız faturayı etkiler.
export function envOf(p: Params, x: Finding): number {
  if (x === 'sunucu') return p.sunucu === 'canli' ? envScore(BASE.sunucu, 'M') : envScore({ ...BASE.sunucu, av: 'A' }, 'L');
  if (x === 'fatura') return envScore(BASE.fatura, p.veri === 'gercek' ? 'H' : 'L');
  return envScore(BASE.baslik, 'M');
}
export const baseOf = (x: Finding) => score(BASE[x]).base;
export const orderOf = (p: Params): readonly Finding[] => [...FINDINGS].sort((a, b) => envOf(p, b) - envOf(p, a));
export const BASE_ORDER: readonly Finding[] = [...FINDINGS].sort((a, b) => baseOf(b) - baseOf(a));

export type Kind = 'temel' | Finding | 'sirala';
export const KINDS: readonly Kind[] = ['temel', 'sunucu', 'fatura', 'baslik', 'sirala'];
const P = (sunucu: Place, veri: Data): Params => ({ sunucu, veri });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('canli', 'gercek') },
  { id: 'canli', show: 'calisma', p: P('canli', 'gercek') },
  { id: 'yalitik', show: 'calisma', p: P('yalitik', 'gercek') },
  { id: 'deneme', show: 'calisma', p: P('yalitik', 'deneme') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({
  a: oneDecimal(baseOf('sunucu')), b: oneDecimal(baseOf('fatura')), c: oneDecimal(baseOf('baslik')),
  x: oneDecimal(envOf(p, 'sunucu')), y: oneDecimal(envOf(p, 'fatura')), z: oneDecimal(envOf(p, 'baslik')),
});
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.sunucu}`), part(`hazir-${p.veri}`)] };
  return { title: part('b-calisma'), body: [part(`sonuc-${p.sunucu}-${p.veri}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

const SEV_MARK: Record<Severity, Mark> = { yok: null, dusuk: 'ok', orta: 'miss', yuksek: 'trap', kritik: 'trap' };
const isFinding = (x: Kind): x is Finding => (FINDINGS as readonly string[]).includes(x);
// Renk önem derecesini gösterir: düşük yeşil, orta sarı, yüksek ve kritik kırmızı.
export const markOf = (x: Kind, p: Params): Mark => (isFinding(x) ? SEV_MARK[severityOf(envOf(p, x))] : null);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const k = shownTicks(stage.show, KINDS.length, q);
  const cur = k > 0 ? KINDS[k - 1]! : null;
  const done = stage.show === 'calisma' && k === KINDS.length;
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const rated = (x: Finding) => KINDS.indexOf(x) < k;
  const order = done ? orderOf(p) : BASE_ORDER;
  const first = orderOf(p)[0]!;

  // Kutudaki değer dile göre çevrilmez; ondalıklı puan orada değil, tabloda ve çubuklarda durur.
  const f = (name: string, value: string): MemFrame['addr']['fields'] => [{ name: { key: `derece.alan.${name}` }, value, tone: 0 }];
  const points = (n: number): Txt => ({ key: 'derece.puan', vars: { n: oneDecimal(n) } });
  const addr: MemFrame['addr'] =
    cur === null
      ? { title: { key: 'derece.baslik' }, op: { key: 'derece.bekliyor' }, fields: f('bulgu', `${FINDINGS.length}`), result: null, mark: null }
      : isFinding(cur)
        ? { title: { key: 'derece.baslik' }, op: { key: `derece.ad.${cur}` }, fields: f('sira', `${FINDINGS.indexOf(cur) + 1} / ${FINDINGS.length}`), result: { key: `derece.derece.${severityOf(envOf(p, cur))}` }, mark: curMark }
        : { title: { key: 'derece.baslik' }, op: { key: `derece.op.${cur}` }, fields: f('bulgu', `${FINDINGS.length}`), result: { key: `derece.sonuc.${cur}` }, mark: curMark };

  const rows: Txt[][] = FINDINGS.map((x) => [{ key: `derece.ad.${x}` }, cur === null ? '-' : points(baseOf(x)), rated(x) ? points(envOf(p, x)) : '-']);
  // Çubuk, puanın 10 üzerinden payıdır; sıralama değişince satırların yeri de değişir.
  const bar = (x: Finding): MemCell[] => {
    const s = rated(x) ? envOf(p, x) : baseOf(x);
    const cells: MemCell[] = [{ w: s, text: points(s), owner: rated(x) ? 2 : 1, mark: rated(x) && (x === cur || done) ? markOf(x, p) : null }];
    return s < 10 ? [...cells, { w: 10 - s, text: '', owner: null, mark: null, hidden: true }] : cells;
  };

  return {
    owners: ['0', 'temel', 'cevre', 'bulgu'],
    addr,
    mmu: {
      title: { key: 'derece.tablo' },
      cols: [{ key: 'derece.bulguAd' }, { key: 'derece.temelAd' }, { key: 'derece.cevreAd' }],
      rows,
      hit: cur !== null && isFinding(cur) ? FINDINGS.indexOf(cur) : null,
      mark: cur !== null && isFinding(cur) ? curMark : null,
      note: cur === null ? null : { key: isFinding(cur) ? `derece.not.${cur === 'sunucu' ? p.sunucu : cur === 'fatura' ? p.veri : 'ayni'}` : `derece.not.${cur}` },
    },
    memory: { title: { key: done ? 'derece.bellek.sira' : 'derece.bellek.temel' }, rows: order.map((x) => ({ label: { key: `derece.ad.${x}` }, cells: cur === null ? [{ w: 1, text: '', owner: null, mark: null }] : bar(x) })) },
    trace: {
      slots: KINDS.length,
      items: KINDS.slice(0, k).map((x) => ({ text: { key: `derece.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: done ? 'derece.sayac.yeni' : 'derece.sayac.eski' }],
    },
    time: k,
    // Bu konuda rapor okunmaz, bulgular puanlanır; başlangıç yazısı ünitenin ortak yazısı değildir.
    event: cur === null ? { key: 'derece.basla' } : { key: cur === 'sunucu' ? `derece.ev.sunucu.${p.sunucu}` : cur === 'fatura' ? `derece.ev.fatura.${p.veri}` : cur === 'sirala' ? `derece.ev.sirala.${first === BASE_ORDER[0] ? 'ayni' : 'degisti'}` : `derece.ev.${cur}` },
    summary: done ? { key: `derece.bitti.${first}`, vars: { n: oneDecimal(envOf(p, first)) } } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: orderOf(p)[0]!, vars: { n: oneDecimal(envOf(p, orderOf(p)[0]!)) } });

export const dereceDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'sunucu', options: PLACES },
    { key: 'veri', options: DATA },
  ],
  cell: cellOf,
};
