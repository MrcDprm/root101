import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { modPow } from './rsa.ts';
import { sha256, utf8 } from './sha256.ts';

// Dijital imza, RSA ile: imzalayan mesajın özetini çıkarır ve gizli d ile s = h^d mod n hesaplar. Doğrulayan herkes açık
// e ile s^e mod n hesaplar ve mesajın özetiyle karşılaştırır. Burada anahtarlar küçük olduğu için özet SHA-256'nın ilk
// 16 bitinin n'ye göre kalanıdır. Mesajı değiştiren saldırgan imzayı uyduramaz. Kendi anahtarıyla imzalayıp kendi açık
// anahtarını Ali'ninmiş gibi bir dizine koyarsa, anahtarı denetlemeyen Bora sahte imzayı kabul eder; anahtar bir
// sertifikayla doğrulanırsa imza tutmaz.

export const ATTACKS = ['yok', 'mesaj', 'anahtar'] as const;
export type Attack = (typeof ATTACKS)[number];
export const SOURCES = ['dizin', 'sertifika'] as const;
export type Source = (typeof SOURCES)[number];
export type Params = { readonly saldiri: Attack; readonly dogrulama: Source };
export const ALL_PARAMS: readonly Params[] = ATTACKS.flatMap((saldiri) => SOURCES.map((dogrulama) => ({ saldiri, dogrulama })));

export interface Key {
  readonly n: number;
  readonly e: number;
  readonly d: number;
}
// Ali'nin anahtarı RSA konusundaki büyük anahtar, 53 × 61. Saldırganınki 47 × 59.
export const ALI: Key = { n: 3233, e: 17, d: 2753 };
export const EVE: Key = { n: 2773, e: 17, d: 157 };
export const MESSAGE = '190 TL';
export const FORGED = '990 TL';

// Özetin ilk 16 biti, anahtarın n'sine göre kalan.
export const digest16 = (m: string) => {
  const h = sha256(utf8(m));
  return h[0]! * 256 + h[1]!;
};
export const hashFor = (m: string, k: Key) => digest16(m) % k.n;
export const sign = (m: string, k: Key) => modPow(hashFor(m, k), k.d, k.n);
export const open = (s: number, k: Key) => modPow(s, k.e, k.n);

// İmzalayan, gönderilen mesaj ve imza, Bora'nın kullandığı açık anahtar.
export const signerOf = (p: Params) => (p.saldiri === 'anahtar' ? 'saldirgan' : 'ali');
export const signerKey = (p: Params) => (p.saldiri === 'anahtar' ? EVE : ALI);
export const signedMessage = (p: Params) => (p.saldiri === 'anahtar' ? FORGED : MESSAGE);
export const sentMessage = (p: Params) => (p.saldiri === 'yok' ? MESSAGE : FORGED);
export const signature = (p: Params) => sign(signedMessage(p), signerKey(p));
export const swapped = (p: Params) => p.saldiri === 'anahtar' && p.dogrulama === 'dizin';
export const boraKey = (p: Params) => (swapped(p) ? EVE : ALI);
export const expected = (p: Params) => hashFor(sentMessage(p), boraKey(p));
export const fromSignature = (p: Params) => open(signature(p), boraKey(p));
export const valid = (p: Params) => fromSignature(p) === expected(p);
export type Outcome = 'gercek' | 'red' | 'sahte';
export const outcomeOf = (p: Params): Outcome => (!valid(p) ? 'red' : p.saldiri === 'yok' ? 'gercek' : 'sahte');

export type Kind = 'ozet' | 'imzala' | 'gonder' | 'anahtar' | 'ozet2' | 'dogrula';
export interface Step {
  readonly kind: Kind;
}
export function simulate(_p: Params): Step[] {
  return (['ozet', 'imzala', 'gonder', 'anahtar', 'ozet2', 'dogrula'] as const).map((kind) => ({ kind }));
}

const P = (saldiri: Attack, dogrulama: Source): Params => ({ saldiri, dogrulama });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('yok', 'dizin') },
  { id: 'imza', show: 'calisma', p: P('yok', 'dizin') },
  { id: 'mesaj', show: 'calisma', p: P('mesaj', 'dizin') },
  { id: 'anahtar', show: 'calisma', p: P('anahtar', 'dizin') },
  { id: 'sertifika', show: 'calisma', p: P('anahtar', 'sertifika') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const k = signerKey(p);
  const b = boraKey(p);
  return { m: MESSAGE, ms: signedMessage(p), m2: sentMessage(p), h: hashFor(signedMessage(p), k), d: k.d, n: k.n, s: signature(p), e: b.e, bn: b.n, x: fromSignature(p), y: expected(p) };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.saldiri}`), part(`hazir-${p.dogrulama}`)] };
  const o = outcomeOf(p);
  const body = [part(`sonuc-${p.saldiri}-${o}`, v)];
  if (o === 'sahte') body.push(part('sonuc-pki'));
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
  const v = vars(p);
  const byEve = signerOf(p) === 'saldirgan';
  const o = outcomeOf(p);
  const verdict: Mark = o === 'sahte' ? 'trap' : 'ok';
  const cell = (text: string, show: boolean, owner: number, mark: Mark = null): MemCell => ({ w: 1, text: show ? text : '', owner: show ? owner : null, mark: show ? mark : null });

  // İmzalayanın satırı: Ali ya da saldırgan özetler ve imzalar.
  const signerRow = (mine: boolean, owner: number, mark: Mark) => [
    cell(`m = ${signedMessage(p)}`, mine && has('ozet'), owner),
    cell(`h = ${v.h}`, mine && has('ozet'), owner, mine && now('ozet') ? 'new' : null),
    cell(`s = ${v.s}`, mine && has('imzala'), owner, mine && now('imzala') ? mark : null),
  ];
  const aliRow = signerRow(!byEve, 1, 'new');
  const eveRow: MemCell[] =
    p.saldiri === 'mesaj'
      ? [cell(`m = ${FORGED}`, has('gonder'), 3, now('gonder') ? 'trap' : null), cell(`s = ${v.s}`, has('gonder'), 3), cell('', false, 3)]
      : signerRow(byEve, 3, 'trap');
  const boraRow = [
    cell(`n = ${v.bn}`, has('anahtar'), 2, now('anahtar') ? (swapped(p) ? 'trap' : 'new') : null),
    cell(`h = ${v.y}`, has('ozet2'), 2, now('ozet2') ? 'new' : null),
    cell(`s^e = ${v.x}`, has('dogrula'), 2, has('dogrula') ? verdict : null),
  ];

  const field = (name: Txt, value: number | string, tone: 0 | 1 | 2) => ({ name, value: String(value), tone });
  const who = byEve ? 'saldirgan' : 'ali';
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'imza.baslik' };
    if (cur === null) return { title, op: { key: 'imza.bekliyor' }, fields: [field({ key: 'imza.mesaj' }, MESSAGE, 0), field('n', ALI.n, 1), field('e', ALI.e, 2)], result: null, mark: null };
    switch (cur.kind) {
      case 'ozet':
        return { title, op: { key: `imza.opOzet.${who}` }, fields: [field({ key: 'imza.mesaj' }, signedMessage(p), 0), field('h', v.h, 2)], result: { key: 'imza.sonucOzet', vars: { n: v.n } }, mark: 'new' };
      case 'imzala':
        return { title, op: `${v.h}^${v.d} mod ${v.n}`, fields: [field('h', v.h, 0), field('d', v.d, 1), field('s', v.s, 2)], result: { key: `imza.sonucImza.${who}` }, mark: byEve ? 'trap' : 'new' };
      case 'gonder':
        return {
          title,
          op: { key: `imza.opGonder.${p.saldiri}` },
          fields: [field({ key: 'imza.mesaj' }, sentMessage(p), 0), field({ key: 'imza.imza' }, v.s, 2)],
          result: { key: `imza.sonucGonder.${p.saldiri}` },
          mark: p.saldiri === 'yok' ? 'new' : 'trap',
        };
      case 'anahtar':
        return { title, op: { key: 'imza.opAnahtar' }, fields: [field('n', v.bn, 0), field('e', v.e, 2)], result: { key: `imza.sonucAnahtar.${swapped(p) ? 'sahte' : p.dogrulama}` }, mark: swapped(p) ? 'trap' : 'ok' };
      case 'ozet2':
        return { title, op: { key: 'imza.opOzet2' }, fields: [field({ key: 'imza.mesaj' }, sentMessage(p), 0), field('h', v.y, 2)], result: { key: 'imza.sonucOzet', vars: { n: v.bn } }, mark: 'new' };
      case 'dogrula':
        return { title, op: `${v.s}^${v.e} mod ${v.bn}`, fields: [field({ key: 'imza.imzadan' }, v.x, 0), field({ key: 'imza.ozetten' }, v.y, 2)], result: { key: valid(p) ? 'imza.sonucKabul' : 'imza.sonucRed' }, mark: verdict };
    }
  };
  // Açık anahtarlar: Ali'ninki her zaman, saldırgan anahtar değiştirdiyse onunki de. Bora'nın kullandığı satır işaretlenir.
  const keys: { who: Txt; key: Key }[] = [{ who: 'Ali', key: ALI }, ...(p.saldiri === 'anahtar' ? [{ who: { key: 'imza.saldirganSatir' } as Txt, key: EVE }] : [])];
  const usedRow = keys.findIndex((x) => x.key === boraKey(p));
  const keyNow = now('anahtar') || now('dogrula');

  const chip = (x: Step): { text: Txt; mark: Mark } => {
    switch (x.kind) {
      case 'ozet':
        return { text: String(v.h), mark: null };
      case 'imzala':
        return { text: String(v.s), mark: byEve ? 'trap' : null };
      case 'gonder':
        return { text: sentMessage(p), mark: p.saldiri === 'yok' ? null : 'trap' };
      case 'anahtar':
        return { text: String(v.bn), mark: swapped(p) ? 'trap' : null };
      case 'ozet2':
        return { text: String(v.y), mark: null };
      case 'dogrula':
        return { text: { key: valid(p) ? 'imza.kabul' : 'imza.red' }, mark: verdict };
    }
  };
  const event = (): Txt | null => {
    if (cur === null) return null;
    if (cur.kind === 'ozet' || cur.kind === 'imzala') return { key: `imza.ev.${cur.kind}.${who}`, vars: v };
    if (cur.kind === 'gonder') return { key: `imza.ev.gonder.${p.saldiri}`, vars: v };
    if (cur.kind === 'anahtar') return { key: `imza.ev.anahtar.${swapped(p) ? 'sahte' : p.dogrulama}`, vars: v };
    if (cur.kind === 'ozet2') return { key: 'imza.ev.ozet2', vars: v };
    return { key: valid(p) ? 'imza.ev.kabul' : 'imza.ev.red', vars: v };
  };

  return {
    owners: ['0', 'ali', 'bora', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'imza.tablo' },
      cols: [{ key: 'imza.kim' }, 'n', 'e'],
      rows: keys.map((x): Txt[] => [x.who, String(x.key.n), String(x.key.e)]),
      hit: has('anahtar') && keyNow ? usedRow : null,
      mark: has('anahtar') && keyNow ? (swapped(p) ? 'trap' : 'ok') : null,
      note: cur === null ? null : { key: `imza.not.${p.dogrulama}` },
    },
    memory: {
      title: { key: 'imza.bellek' },
      rows: [
        { label: 'Ali', cells: aliRow },
        { label: { key: 'imza.saldirganSatir' }, cells: eveRow },
        { label: 'Bora', cells: boraRow },
      ],
    },
    trace: {
      slots: s.length,
      items: shown.map(chip),
      stats: has('anahtar') ? [{ key: 'imza.sayac', vars: { n: v.bn } }] : [],
    },
    time: k,
    event: event(),
    summary: done ? { key: `imza.bitti.${o}`, vars: v } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const imzaDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'saldiri', options: ATTACKS },
    { key: 'dogrulama', options: SOURCES },
  ],
  cell: cellOf,
};
