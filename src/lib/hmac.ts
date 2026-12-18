import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { hexOf, hmacSha256, sha256, utf8 } from './sha256.ts';

// Mesaj doğrulama kodu: Ali 190 TL ödeme emrinin yanına bir etiket koyar, Bora etiketi yeniden hesaplayıp karşılaştırır.
// Etiket düz SHA-256 ise anahtar yoktur; mesajı değiştiren saldırgan yeni etiketi kendisi hesaplar ve Bora sahte emri
// kabul eder. Etiket HMAC-SHA256 ise anahtarı yalnız Ali ile Bora bilir; değiştirilen mesajın etiketi tutmaz. HMAC eski
// bir mesajın olduğu gibi yeniden yollanmasını yakalamaz; buna sıra numarası ya da tek kullanımlık sayı gerekir.
// Sahnede etiketin ilk 4 baytı görünür.

export const TAGS = ['ozet', 'hmac'] as const;
export type Tag = (typeof TAGS)[number];
export const ATTACKS = ['degistirir', 'tekrarlar'] as const;
export type Attack = (typeof ATTACKS)[number];
export type Params = { readonly etiket: Tag; readonly saldirgan: Attack };
export const ALL_PARAMS: readonly Params[] = TAGS.flatMap((etiket) => ATTACKS.map((saldirgan) => ({ etiket, saldirgan })));

export const MESSAGE = '190 TL' as const;
export const FORGED = '990 TL' as const;
export const AMOUNTS: Readonly<Record<typeof MESSAGE | typeof FORGED, number>> = { [MESSAGE]: 190, [FORGED]: 990 };
export const KEY = 'gizli-anahtar';
export const BYTES = 4;
export const tagOf = (t: Tag, m: string): string => hexOf((t === 'hmac' ? hmacSha256(utf8(KEY), utf8(m)) : sha256(utf8(m))).slice(0, BYTES));

export type Kind = 'etiket' | 'gonder' | 'degistir' | 'dogrula' | 'tekrar' | 'dogrula2';
export interface Step {
  readonly kind: Kind;
}
export function simulate(p: Params): Step[] {
  const kinds: Kind[] = p.saldirgan === 'degistirir' ? ['etiket', 'gonder', 'degistir', 'dogrula'] : ['etiket', 'gonder', 'dogrula', 'tekrar', 'dogrula2'];
  return kinds.map((kind) => ({ kind }));
}
// Saldırganın yolladığı: değiştirirse 990 TL ve elindeki en iyi etiket; düz özette yeni hesap, HMAC'te anahtar olmadığı
// için eski etiket.
export const forgedTag = (p: Params) => (p.etiket === 'ozet' ? tagOf('ozet', FORGED) : tagOf(p.etiket, MESSAGE));
// Bora'ya ulaşan her mesaj: içerik, gelen etiket, Bora'nın hesapladığı etiket ve saldırganın elinden geçip geçmediği.
export interface Delivery {
  readonly at: Kind;
  readonly m: typeof MESSAGE | typeof FORGED;
  readonly tag: string;
  readonly expected: string;
  readonly attacker: boolean;
}
export function deliveries(p: Params): Delivery[] {
  if (p.saldirgan === 'degistirir') return [{ at: 'dogrula', m: FORGED, tag: forgedTag(p), expected: tagOf(p.etiket, FORGED), attacker: true }];
  const real = { m: MESSAGE, tag: tagOf(p.etiket, MESSAGE), expected: tagOf(p.etiket, MESSAGE) };
  return [
    { at: 'dogrula', ...real, attacker: false },
    { at: 'dogrula2', ...real, attacker: true },
  ];
}
export const accepted = (d: Delivery) => d.tag === d.expected;
export const paid = (p: Params) => deliveries(p).filter(accepted).reduce((a, d) => a + AMOUNTS[d.m]!, 0);
export type Outcome = 'sahte' | 'red' | 'tekrar';
export const outcomeOf = (p: Params): Outcome => (p.saldirgan === 'tekrarlar' ? 'tekrar' : accepted(deliveries(p)[0]!) ? 'sahte' : 'red');

const P = (etiket: Tag, saldirgan: Attack): Params => ({ etiket, saldirgan });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('ozet', 'degistirir') },
  { id: 'ozet', show: 'calisma', p: P('ozet', 'degistirir') },
  { id: 'hmac', show: 'calisma', p: P('hmac', 'degistirir') },
  { id: 'tekrar', show: 'calisma', p: P('hmac', 'tekrarlar') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ m: MESSAGE, m2: FORGED, t: tagOf(p.etiket, MESSAGE), t2: tagOf(p.etiket, FORGED), f: forgedTag(p), o: paid(p) });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.etiket}`), part(`hazir-${p.saldirgan}`)] };
  const o = outcomeOf(p);
  const body = [part(o === 'tekrar' ? 'sonuc-tekrar' : `sonuc-${p.etiket}-${o}`, v)];
  if (o === 'tekrar') body.push(part('sonuc-sira'));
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
  const has = (kind: Kind) => shown.some((x) => x.kind === kind);
  const now = (kind: Kind) => cur?.kind === kind;
  const ds = deliveries(p);
  const checked = ds.filter((d) => has(d.at));
  const total = checked.filter(accepted).reduce((a, d) => a + AMOUNTS[d.m]!, 0);
  const tag = tagOf(p.etiket, MESSAGE);
  const change = p.saldirgan === 'degistirir';
  const fname: Txt = { key: `hmac.ad.${p.etiket}` };
  // Bora'nın kararının işareti: gerçek mesajı kabul yeşil, saldırganınkini kabul kırmızı, saldırganınkini red yeşil.
  const verdict = (d: Delivery): Mark => (accepted(d) && d.attacker ? 'trap' : 'ok');
  const cell = (text: Txt, show: boolean, owner: number, mark: Mark = null): MemCell => ({ w: 1, text: show ? text : '', owner: show ? owner : null, mark: show ? mark : null });
  const last = checked[checked.length - 1];

  const aliRow = [cell(`m = ${MESSAGE}`, true, 1), cell(`t = ${tag}`, has('etiket'), 1, now('etiket') ? 'new' : null), cell({ key: `hmac.anahtarHucre.${p.etiket}` }, true, 1)];
  const eveRow = [
    cell(`m = ${MESSAGE}`, has('gonder'), 3, now('gonder') ? 'new' : null),
    cell(`t = ${tag}`, has('gonder'), 3, now('gonder') ? 'new' : null),
    change ? cell(`${FORGED}, ${forgedTag(p)}`, has('degistir'), 3, now('degistir') ? 'trap' : null) : cell({ key: 'hmac.tekrarHucre' }, has('tekrar'), 3, now('tekrar') ? 'trap' : null),
  ];
  const boraRow = [
    cell(last ? { key: 'hmac.hesapHucre', vars: { t: last.expected } } : '', !!last, 2, last && (now('dogrula') || now('dogrula2')) ? 'new' : null),
    cell({ key: 'hmac.kabulHucre', vars: { n: checked.filter(accepted).length } }, !!last, 2),
    cell({ key: 'hmac.odenenHucre', vars: { t: total } }, !!last, 2, last ? verdict(last) : null),
  ];

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'hmac.baslik' };
    if (cur === null) return { title, op: fname, fields: [field({ key: 'hmac.mesaj' }, MESSAGE, 0), field({ key: 'hmac.anahtar' }, p.etiket === 'hmac' ? 'K' : '-', 1)], result: null, mark: null };
    switch (cur.kind) {
      case 'etiket':
        return { title, op: { key: 'hmac.opEtiket' }, fields: [field({ key: 'hmac.mesaj' }, MESSAGE, 0), field({ key: 'hmac.etiket' }, tag, 2)], result: fname, mark: 'new' };
      case 'gonder':
        return { title, op: { key: 'hmac.opGonder' }, fields: [field({ key: 'hmac.mesaj' }, MESSAGE, 0), field({ key: 'hmac.etiket' }, tag, 2)], result: { key: 'hmac.sonucAcik' }, mark: 'new' };
      case 'degistir':
        return {
          title,
          op: { key: 'hmac.opDegistir' },
          fields: [field({ key: 'hmac.mesaj' }, FORGED, 0), field({ key: 'hmac.etiket' }, forgedTag(p), 2)],
          result: { key: p.etiket === 'ozet' ? 'hmac.sonucYeniden' : 'hmac.sonucAnahtarsiz' },
          mark: 'trap',
        };
      case 'tekrar':
        return { title, op: { key: 'hmac.opTekrar' }, fields: [field({ key: 'hmac.mesaj' }, MESSAGE, 0), field({ key: 'hmac.etiket' }, tag, 2)], result: { key: 'hmac.sonucKayit' }, mark: 'trap' };
      case 'dogrula':
      case 'dogrula2': {
        const d = ds.find((x) => x.at === cur.kind)!;
        return {
          title,
          op: { key: 'hmac.opDogrula' },
          fields: [field({ key: 'hmac.gelen' }, d.tag, 0), field({ key: 'hmac.hesap' }, d.expected, 2)],
          result: { key: accepted(d) ? 'hmac.sonucKabul' : 'hmac.sonucRed', vars: { m: d.m } },
          mark: verdict(d),
        };
      }
    }
  };
  const rows = checked.map((d): Txt[] => [d.m, d.tag, { key: accepted(d) ? 'hmac.kabul' : 'hmac.red' }]);
  const hitRow = cur?.kind === 'dogrula' || cur?.kind === 'dogrula2' ? checked.length - 1 : null;

  const chip = (x: Step): { text: Txt; mark: Mark } => {
    switch (x.kind) {
      case 'etiket':
        return { text: tag, mark: null };
      case 'gonder':
        return { text: MESSAGE, mark: null };
      case 'degistir':
        return { text: FORGED, mark: 'trap' };
      case 'tekrar':
        return { text: MESSAGE, mark: 'trap' };
      case 'dogrula':
      case 'dogrula2': {
        const d = ds.find((y) => y.at === x.kind)!;
        return { text: { key: accepted(d) ? 'hmac.kabul' : 'hmac.red' }, mark: verdict(d) };
      }
    }
  };
  const event = (): Txt | null => {
    if (cur === null) return null;
    const v = vars(p);
    if (cur.kind === 'dogrula' || cur.kind === 'dogrula2') {
      const d = ds.find((x) => x.at === cur.kind)!;
      return { key: accepted(d) ? 'hmac.evKabul' : 'hmac.evRed', vars: { m: d.m, x: d.tag, y: d.expected } };
    }
    if (cur.kind === 'degistir') return { key: `hmac.evDegistir.${p.etiket}`, vars: v };
    return { key: `hmac.ev.${cur.kind}`, vars: { ...v, f: { ozet: 'SHA-256', hmac: 'HMAC' }[p.etiket] } };
  };

  return {
    owners: ['0', 'ali', 'bora', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'hmac.tablo' },
      cols: [{ key: 'hmac.mesaj' }, { key: 'hmac.etiket' }, { key: 'hmac.karar' }],
      rows,
      hit: hitRow,
      mark: hitRow === null || !last ? null : verdict(last),
      note: cur === null ? null : { key: `hmac.not.${p.etiket}` },
    },
    memory: {
      title: { key: 'hmac.bellek' },
      rows: [
        { label: 'Ali', cells: aliRow },
        { label: { key: 'hmac.saldirganSatir' }, cells: eveRow },
        { label: 'Bora', cells: boraRow },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map(chip),
      stats: checked.length === 0 ? [] : [{ key: 'hmac.sayac', vars: { t: total } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `hmac.bitti.${outcomeOf(p)}`, vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const hmacDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'etiket', options: TAGS },
    { key: 'saldirgan', options: ATTACKS },
  ],
  cell: cellOf,
};
