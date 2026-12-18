import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { modPow } from './rsa.ts';

// Diffie-Hellman: p asalı ve g tabanı herkese açıktır. Ali gizli a seçer ve A = g^a mod p yollar, Bora gizli b seçer ve
// B = g^b mod p yollar. Ali B^a, Bora A^b hesaplar; ikisi de g^(a × b) mod p bulur. Dinleyen saldırgan A ve B'yi görür,
// ama a ya da b olmadan ortak değeri hesaplayamaz. Araya giren saldırgan A ile B'yi tutup kendi E değerini yollarsa iki
// tarafla ayrı ayrı anahtar kurar. Değerler uzun süreli anahtarla imzalanırsa sahte E'nin imzası tutmaz.

export const ATTACKERS = ['dinler', 'araya'] as const;
export type Attacker = (typeof ATTACKERS)[number];
export const CHECKS = ['yok', 'imza'] as const;
export type Check = (typeof CHECKS)[number];
export type Params = { readonly saldirgan: Attacker; readonly dogrulama: Check };
export const ALL_PARAMS: readonly Params[] = ATTACKERS.flatMap((saldirgan) => CHECKS.map((dogrulama) => ({ saldirgan, dogrulama })));

// Açık değerler ve üç tarafın gizli üsleri.
export const PRIME = 23;
export const GEN = 5;
export const SECRETS = { a: 6, b: 15, e: 9 } as const;
export const pub = (x: number) => modPow(GEN, x, PRIME);
export const A = pub(SECRETS.a);
export const B = pub(SECRETS.b);
export const E = pub(SECRETS.e);

export type Kind = 'aliA' | 'gonderA' | 'boraB' | 'gonderB' | 'aliS' | 'boraS' | 'red';
export interface Step {
  readonly kind: Kind;
}
export const tampered = (p: Params) => p.saldirgan === 'araya';
export const caught = (p: Params) => tampered(p) && p.dogrulama === 'imza';
export function simulate(p: Params): Step[] {
  const kinds: Kind[] = caught(p) ? ['aliA', 'gonderA', 'red'] : ['aliA', 'gonderA', 'boraB', 'gonderB', 'aliS', 'boraS'];
  return kinds.map((kind) => ({ kind }));
}
// Her tarafa ulaşan değer: saldırgan araya girerse kendi E'si.
export const toBora = (p: Params) => (tampered(p) ? E : A);
export const toAli = (p: Params) => (tampered(p) ? E : B);
export const aliKey = (p: Params) => modPow(toAli(p), SECRETS.a, PRIME);
export const boraKey = (p: Params) => modPow(toBora(p), SECRETS.b, PRIME);
// Ortadaki saldırganın iki taraftan biriyle kurduğu anahtar.
export const eveWithAli = () => modPow(A, SECRETS.e, PRIME);
export const eveWithBora = () => modPow(B, SECRETS.e, PRIME);
export type Outcome = 'gizli' | 'elegecti' | 'fark';
export const outcomeOf = (p: Params): Outcome => (caught(p) ? 'fark' : tampered(p) ? 'elegecti' : 'gizli');

const P = (saldirgan: Attacker, dogrulama: Check): Params => ({ saldirgan, dogrulama });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('dinler', 'yok') },
  { id: 'dinler', show: 'calisma', p: P('dinler', 'yok') },
  { id: 'araya', show: 'calisma', p: P('araya', 'yok') },
  { id: 'imza', show: 'calisma', p: P('araya', 'imza') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ p: PRIME, g: GEN, a: SECRETS.a, b: SECRETS.b, e: SECRETS.e, A, B, E, s: aliKey(p), s1: eveWithAli(), s2: eveWithBora(), n: PRIME - 1 });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.saldirgan}`), part(`hazir-${p.dogrulama}`)] };
  const o = outcomeOf(p);
  const body = [part(`sonuc-${o}`, v)];
  if (o === 'gizli') body.push(part('sonuc-kucuk', v));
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
  const mitm = tampered(p);
  const cell = (text: string, show: boolean, owner: number, mark: Mark = null): MemCell => ({ w: 1, text: show ? text : '', owner: show ? owner : null, mark: show ? mark : null });

  const aliRow = [
    cell(`a = ${SECRETS.a}`, has('aliA'), 1, now('aliA') ? 'new' : null),
    cell(`A = ${A}`, has('aliA'), 1, now('aliA') ? 'new' : null),
    cell(`s = ${aliKey(p)}`, has('aliS'), 1, now('aliS') ? (mitm ? 'trap' : 'ok') : null),
  ];
  const boraRow = [
    cell(`b = ${SECRETS.b}`, has('boraB'), 2, now('boraB') ? 'new' : null),
    cell(`B = ${B}`, has('boraB'), 2, now('boraB') ? 'new' : null),
    cell(`s = ${boraKey(p)}`, has('boraS'), 2, now('boraS') ? (mitm ? 'trap' : 'ok') : null),
  ];
  const eveRow = mitm
    ? [
        cell(`e = ${SECRETS.e}`, has('gonderA'), 3, now('gonderA') ? 'new' : null),
        cell(`Ali: ${eveWithAli()}`, has('aliS'), 3, now('aliS') ? 'trap' : null),
        cell(`Bora: ${eveWithBora()}`, has('boraS'), 3, now('boraS') ? 'trap' : null),
      ]
    : [
        cell(`A = ${A}`, has('gonderA'), 3, now('gonderA') ? 'miss' : null),
        cell(`B = ${B}`, has('gonderB'), 3, now('gonderB') ? 'miss' : null),
        cell('s = ?', has('boraS'), 3, null),
      ];

  // Ağdaki mesajlar: gönderilen ve karşıya ulaşan değer.
  const net: { id: Kind; from: Txt; sent: number; got: number }[] = [
    { id: 'gonderA', from: { key: 'dh.aliden' }, sent: A, got: toBora(p) },
    { id: 'gonderB', from: { key: 'dh.boradan' }, sent: B, got: toAli(p) },
  ];
  const rows = [['p, g', `${PRIME}, ${GEN}`, { key: 'dh.herkes' }] as Txt[], ...net.filter((x) => has(x.id)).map((x): Txt[] => [x.from, String(x.sent), String(x.got)])];
  const netNow = cur === null ? -1 : net.filter((x) => has(x.id)).findIndex((x) => x.id === cur.kind);
  const sentFake = (id: Kind) => mitm && (id === 'gonderA' || id === 'gonderB');

  const field = (name: Txt, value: number | string, tone: 0 | 1 | 2) => ({ name, value: String(value), tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'dh.baslik' };
    if (cur === null) return { title, op: { key: 'dh.bekliyor' }, fields: [field('p', PRIME, 0), field('g', GEN, 1)], result: null, mark: null };
    switch (cur.kind) {
      case 'aliA':
        return { title, op: `Ali: ${GEN}^${SECRETS.a} mod ${PRIME}`, fields: [field('a', SECRETS.a, 0), field('A', A, 2)], result: { key: 'dh.sonucGizli' }, mark: 'new' };
      case 'boraB':
        return { title, op: `Bora: ${GEN}^${SECRETS.b} mod ${PRIME}`, fields: [field('b', SECRETS.b, 0), field('B', B, 2)], result: { key: 'dh.sonucGizli' }, mark: 'new' };
      case 'gonderA':
      case 'gonderB': {
        const sent = cur.kind === 'gonderA' ? A : B;
        const got = cur.kind === 'gonderA' ? toBora(p) : toAli(p);
        return {
          title,
          op: { key: cur.kind === 'gonderA' ? 'dh.opAliden' : 'dh.opBoradan' },
          fields: [field({ key: 'dh.giden' }, sent, 0), field({ key: 'dh.ulasan' }, got, 2)],
          result: { key: mitm ? 'dh.sonucSahte' : p.dogrulama === 'imza' ? 'dh.sonucImzali' : 'dh.sonucAyni' },
          mark: mitm ? 'trap' : 'ok',
        };
      }
      case 'aliS':
        return { title, op: `Ali: ${toAli(p)}^${SECRETS.a} mod ${PRIME}`, fields: [field({ key: 'dh.gelen' }, toAli(p), 0), field('s', aliKey(p), 2)], result: { key: 'dh.sonucS', vars: { s: aliKey(p) } }, mark: mitm ? 'trap' : 'ok' };
      case 'boraS':
        return { title, op: `Bora: ${toBora(p)}^${SECRETS.b} mod ${PRIME}`, fields: [field({ key: 'dh.gelen' }, toBora(p), 0), field('s', boraKey(p), 2)], result: { key: 'dh.sonucS', vars: { s: boraKey(p) } }, mark: mitm ? 'trap' : 'ok' };
      case 'red':
        return { title, op: { key: 'dh.opRed' }, fields: [field({ key: 'dh.gelen' }, E, 0), field({ key: 'dh.imza' }, '✕', 2)], result: { key: 'dh.sonucRed' }, mark: 'ok' };
    }
  };
  const chip = (x: Step): { text: Txt; mark: Mark } => {
    switch (x.kind) {
      case 'aliA':
        return { text: String(A), mark: null };
      case 'boraB':
        return { text: String(B), mark: null };
      case 'gonderA':
        return { text: String(toBora(p)), mark: sentFake(x.kind) ? 'trap' : null };
      case 'gonderB':
        return { text: String(toAli(p)), mark: sentFake(x.kind) ? 'trap' : null };
      case 'aliS':
        return { text: String(aliKey(p)), mark: mitm ? 'trap' : 'ok' };
      case 'boraS':
        return { text: String(boraKey(p)), mark: mitm ? 'trap' : 'ok' };
      case 'red':
        return { text: { key: 'dh.redKutu' }, mark: 'ok' };
    }
  };
  const event = (): Txt | null => {
    if (cur === null) return null;
    const v = vars(p);
    if (cur.kind === 'gonderA' || cur.kind === 'gonderB') {
      const which = cur.kind === 'gonderA' ? 'A' : 'B';
      if (mitm) return { key: `dh.evSahte${which}`, vars: v };
      return { key: `dh.evGecti${which}${p.dogrulama === 'imza' ? 'Imzali' : ''}`, vars: v };
    }
    if (cur.kind === 'aliS') return { key: 'dh.evAliS', vars: { ...v, x: toAli(p), s: aliKey(p) } };
    if (cur.kind === 'boraS') return { key: 'dh.evBoraS', vars: { ...v, x: toBora(p), s: boraKey(p) } };
    return { key: `dh.ev.${cur.kind}`, vars: v };
  };

  return {
    owners: ['0', 'ali', 'bora', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'dh.tablo' },
      cols: [{ key: 'dh.mesaj' }, { key: 'dh.giden' }, { key: 'dh.ulasan' }],
      rows,
      hit: netNow >= 0 ? netNow + 1 : null,
      mark: netNow < 0 ? null : mitm ? 'trap' : 'ok',
      note: cur === null ? null : { key: p.dogrulama === 'imza' ? 'dh.notImza' : 'dh.notYok' },
    },
    memory: {
      title: { key: mitm ? 'dh.bellekAraya' : 'dh.bellek' },
      rows: [
        { label: 'Ali', cells: aliRow },
        { label: 'Bora', cells: boraRow },
        { label: { key: 'dh.saldirganSatir' }, cells: eveRow },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map(chip),
      stats: k === 0 ? [] : [{ key: 'dh.sayac', vars: { n: shown.filter((x) => x.kind === 'gonderA' || x.kind === 'gonderB').length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `dh.bitti.${outcomeOf(p)}`, vars: vars(p) } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const dhDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'saldirgan', options: ATTACKERS },
    { key: 'dogrulama', options: CHECKS },
  ],
  cell: cellOf,
};
