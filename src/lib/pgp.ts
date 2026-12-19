import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { ALI, EVE, FORGED, hashFor, MESSAGE, open, sign, type Key } from './imza.ts';
import { modPow } from './rsa.ts';
import { hexOf, sha256, utf8 } from './sha256.ts';

// PGP ve S/MIME ile e-posta: Ali Bora'ya bir ödeme talimatı yollar, posta sunucusundaki saldırgan iletiyi okur ya da
// değiştirir. İmza Ali'nin gizli anahtarıyla atılır, değişikliği gösterir ama içeriği gizlemez. Şifreleme melez yapılır:
// rastgele bir oturum anahtarı k iletiyi simetrik olarak şifreler, k de Bora'nın açık anahtarıyla sarılır. Bora'nın açık
// anahtarı herkeste olduğu için saldırgan da kendi iletisini şifreleyip yollayabilir; yalnız şifreleme kimin yazdığını
// kanıtlamaz. İkisi birlikte hem gizler hem sahteyi gösterir.

export const PROTECTIONS = ['imza', 'sifreleme', 'ikisi'] as const;
export type Protection = (typeof PROTECTIONS)[number];
export const ATTACKERS = ['okur', 'degistirir'] as const;
export type Attacker = (typeof ATTACKERS)[number];
export type Params = { readonly koruma: Protection; readonly saldirgan: Attacker };
export const ALL_PARAMS: readonly Params[] = PROTECTIONS.flatMap((koruma) => ATTACKERS.map((saldirgan) => ({ koruma, saldirgan })));

// Bora'nın anahtarı 59 × 61; Ali ve saldırganınki dijital imza konusundaki anahtarlar.
export const BORA: Key = { n: 3599, e: 17, d: 1433 };
// Ali'nin ve saldırganın rastgele seçtiği oturum anahtarları.
export const SESSION = 1234;
export const ATTACKER_SESSION = 2024;
// Simetrik şifrelemenin yerine: anahtar ve içerikten türeyen ilk dört bayt.
export const cipherOf = (k: number, body: string) => hexOf(sha256(utf8(`${k}|${body}`))).slice(0, 8);
export const wrap = (k: number) => modPow(k, BORA.e, BORA.n);
export const unwrap = (w: number) => modPow(w, BORA.d, BORA.n);

const signs = (p: Params) => p.koruma !== 'sifreleme';
const encrypts = (p: Params) => p.koruma !== 'imza';
const changed = (p: Params) => p.saldirgan === 'degistirir';

// Ali'nin imzası.
export const aliSig = () => sign(MESSAGE, ALI);
// Saldırgan sahte iletiyi yalnız kendi anahtarıyla imzalayabilir.
export const eveSig = () => sign(FORGED, EVE);
export interface Mail {
  readonly from: 'ali' | 'saldirgan';
  readonly message: string;
  readonly sig: number | null;
  // Şifreliyse gövdenin tele çıkan hali ve sarılı anahtar.
  readonly body: string | null;
  readonly wrapped: number | null;
}
// Ali'nin gönderdiği: ileti, imza, şifreli gövde ve sarılı anahtar.
export function sentMail(p: Params): Mail {
  const sig = signs(p) ? aliSig() : null;
  const inner = sig === null ? MESSAGE : `${MESSAGE}|${sig}`;
  return { from: 'ali', message: MESSAGE, sig, body: encrypts(p) ? cipherOf(SESSION, inner) : null, wrapped: encrypts(p) ? wrap(SESSION) : null };
}
// Saldırganın yerine koyduğu ileti. Şifreli iletiyi açamaz, kendisi yenisini yazar.
export function wireMail(p: Params): Mail {
  if (!changed(p)) return sentMail(p);
  if (!encrypts(p)) return { ...sentMail(p), from: 'saldirgan', message: FORGED };
  const sig = signs(p) ? eveSig() : null;
  const inner = sig === null ? FORGED : `${FORGED}|${sig}`;
  return { from: 'saldirgan', message: FORGED, sig, body: cipherOf(ATTACKER_SESSION, inner), wrapped: wrap(ATTACKER_SESSION) };
}
// Bora'nın imzadan çıkardığı ve iletinin özetinden hesapladığı; imza Ali'nin açık anahtarıyla açılır.
export const fromSig = (p: Params) => open(wireMail(p).sig!, ALI);
export const expected = (p: Params) => hashFor(wireMail(p).message, ALI);
export const valid = (p: Params) => !signs(p) || fromSig(p) === expected(p);
export type Outcome = 'okundu' | 'gizli' | 'red' | 'sahte';
export const outcomeOf = (p: Params): Outcome => (!valid(p) ? 'red' : changed(p) ? 'sahte' : encrypts(p) ? 'gizli' : 'okundu');

export type Kind = 'ozet' | 'imzala' | 'anahtar' | 'sifrele' | 'sar' | 'gonder' | 'saldiri' | 'coz' | 'dogrula';
export interface Step {
  readonly kind: Kind;
}
export function simulate(p: Params): Step[] {
  const kinds: Kind[] = [];
  if (signs(p)) kinds.push('ozet', 'imzala');
  if (encrypts(p)) kinds.push('anahtar', 'sifrele', 'sar');
  kinds.push('gonder', 'saldiri');
  if (encrypts(p)) kinds.push('coz');
  if (signs(p)) kinds.push('dogrula');
  return kinds.map((kind) => ({ kind }));
}

const P = (koruma: Protection, saldirgan: Attacker): Params => ({ koruma, saldirgan });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('imza', 'okur') },
  { id: 'imza', show: 'calisma', p: P('imza', 'degistirir') },
  { id: 'sifre', show: 'calisma', p: P('sifreleme', 'okur') },
  { id: 'sahte', show: 'calisma', p: P('sifreleme', 'degistirir') },
  { id: 'ikisi', show: 'calisma', p: P('ikisi', 'degistirir') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => {
  const s = sentMail(p);
  const w = wireMail(p);
  return {
    m: MESSAGE,
    f: FORGED,
    h: hashFor(MESSAGE, ALI),
    s: aliSig(),
    k: SESSION,
    q: ATTACKER_SESSION,
    c: s.body ?? '',
    w: s.wrapped ?? 0,
    c2: w.body ?? '',
    w2: w.wrapped ?? 0,
    x: signs(p) ? fromSig(p) : 0,
    y: expected(p),
    bn: BORA.n,
    an: ALI.n,
  };
};
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.koruma}`), part(`hazir-${p.saldirgan}`, v)] };
  const body = [part(`sonuc-${p.koruma}-${p.saldirgan}`, v)];
  const o = outcomeOf(p);
  if (o === 'sahte') body.push(part('sonuc-ek-sahte'));
  if (o === 'okundu') body.push(part('sonuc-ek-okundu'));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const has = (kind: Kind) => s.slice(0, k).some((x) => x.kind === kind);
  const now = (kind: Kind) => cur?.kind === kind;
  const v = vars(p);
  const sent = sentMail(p);
  const wire = wireMail(p);
  const o = outcomeOf(p);

  // Saldırı adımının rengi: açık iletiyi okumak ya da iletiyi değiştirmek kırmızı, şifreliyi okuyamamak yeşil.
  const attackMark: Mark = changed(p) || !encrypts(p) ? 'trap' : 'ok';
  const coz: Mark = o === 'sahte' ? 'trap' : changed(p) ? 'new' : 'ok';
  // İmza denetimi tutsa da tutmasa da işini yapmıştır, sahteyi gösterir; bu yüzden hep yeşil.
  const markOf = (kind: Kind): Mark => (kind === 'saldiri' ? attackMark : kind === 'coz' ? coz : kind === 'dogrula' ? 'ok' : 'new');
  const curMark = cur === null ? null : markOf(cur.kind);

  const cell = (text: Txt, show: boolean, owner: number, mark: Mark = null): MemCell => ({ w: 1, text: show ? text : '', owner: show ? owner : null, mark: show ? mark : null });
  const bodyText = (m: Mail) => (m.body !== null ? m.body : m.message);
  // İmza, ileti şifrelenince şifreli gövdenin içine girer; Ali'nin satırında şifreleme adımına kadar açık görünür.
  const sigText = (m: Mail, sealed: boolean): Txt => (m.sig === null ? '-' : sealed ? { key: 'pgp.icinde' } : `s = ${m.sig}`);
  const keyText = (m: Mail) => (m.wrapped === null ? '-' : `K = ${m.wrapped}`);
  // Ali'nin hazırladığı ileti; alanlar ilgili adımda belirir.
  const ready = (kind: Kind) => has(kind) || has('gonder');
  const aliRow: MemCell[] = [
    cell(encrypts(p) && has('sifrele') ? (sent.body ?? '') : MESSAGE, true, 1, now('sifrele') ? 'new' : null),
    cell(sigText(sent, sent.body !== null && ready('sifrele')), signs(p) ? ready('imzala') : true, 1, now('imzala') ? 'new' : null),
    cell(keyText(sent), encrypts(p) ? ready('sar') : true, 1, now('sar') ? 'new' : null),
  ];
  // Hattaki ileti: saldırganın gördüğü ya da yerine koyduğu.
  const onWire = has('saldiri') ? wire : sent;
  const wireOwner = has('saldiri') && changed(p) ? 3 : 1;
  const wireMark = (field: 'body' | 'sig' | 'key'): Mark => {
    if (!has('saldiri')) return null;
    if (changed(p)) {
      const differs = field === 'body' ? bodyText(wire) !== bodyText(sent) : field === 'sig' ? wire.sig !== sent.sig : wire.wrapped !== sent.wrapped;
      return differs ? 'trap' : null;
    }
    return field === 'body' ? (encrypts(p) ? 'ok' : 'trap') : null;
  };
  const wireRow: MemCell[] = [
    cell(bodyText(onWire), has('gonder'), wireOwner, wireMark('body')),
    cell(sigText(onWire, onWire.body !== null), has('gonder'), wireOwner, wireMark('sig')),
    cell(keyText(onWire), has('gonder'), wireOwner, wireMark('key')),
  ];
  // Bora'nın elindeki: çözülen ileti ve imza denetimi.
  const opened = encrypts(p) ? has('coz') : has('saldiri');
  const boraRow: MemCell[] = [
    cell(wire.message, opened, 2, opened ? (o === 'sahte' ? 'trap' : o === 'red' ? null : 'ok') : null),
    cell(encrypts(p) ? `k = ${unwrap(wire.wrapped!)}` : '-', encrypts(p) ? has('coz') : opened, 2),
    cell(signs(p) ? { key: valid(p) ? 'pgp.tuttu' : 'pgp.tutmadi' } : { key: 'pgp.imzasiz' }, signs(p) ? has('dogrula') : opened, 2, (signs(p) ? has('dogrula') : opened) ? (o === 'sahte' ? 'trap' : 'ok') : null),
  ];

  const field = (name: Txt, value: number | string, tone: 0 | 1 | 2) => ({ name, value: String(value), tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'pgp.baslik' };
    if (cur === null) return { title, op: { key: `pgp.ad.${p.koruma}` }, fields: [field({ key: 'pgp.ileti' }, MESSAGE, 0)], result: null, mark: null };
    const r = (key: string): Txt => ({ key: `pgp.sonuc.${key}` });
    const base = { title, mark: curMark };
    switch (cur.kind) {
      case 'ozet':
        return { ...base, op: 'SHA-256', fields: [field({ key: 'pgp.ileti' }, MESSAGE, 0), field('h', v.h, 2)], result: r('ozet') };
      case 'imzala':
        return { ...base, op: `${v.h}^${ALI.d} mod ${ALI.n}`, fields: [field('s', v.s, 0)], result: r('imzala') };
      case 'anahtar':
        return { ...base, op: { key: 'pgp.opAnahtar' }, fields: [field('k', SESSION, 0)], result: r('anahtar') };
      case 'sifrele':
        return { ...base, op: 'AES', fields: [field({ key: 'pgp.sifreli' }, sent.body!, 0)], result: r(signs(p) ? 'sifreleIkisi' : 'sifrele') };
      case 'sar':
        return { ...base, op: `${SESSION}^${BORA.e} mod ${BORA.n}`, fields: [field('K', sent.wrapped!, 0)], result: r('sar') };
      case 'gonder':
        return { ...base, op: { key: 'pgp.opGonder' }, fields: [field({ key: 'pgp.giden' }, bodyText(sent), 0)], result: r(encrypts(p) ? 'gonderSifreli' : 'gonderAcik') };
      case 'saldiri':
        return changed(p)
          ? { ...base, op: { key: 'pgp.opDegistir' }, fields: [field({ key: 'pgp.yeni' }, encrypts(p) ? wire.body! : FORGED, 0)], result: r(encrypts(p) ? 'yeniIleti' : 'degisti') }
          : { ...base, op: { key: 'pgp.opOku' }, fields: [field({ key: 'pgp.okunan' }, bodyText(sent), 0)], result: r(encrypts(p) ? 'okunamadi' : 'okundu') };
      case 'coz':
        return { ...base, op: `${wire.wrapped}^${BORA.d} mod ${BORA.n}`, fields: [field('k', unwrap(wire.wrapped!), 0), field({ key: 'pgp.ileti' }, wire.message, 2)], result: r(changed(p) ? 'cozSahte' : 'coz') };
      case 'dogrula':
        return { ...base, op: `${wire.sig}^${ALI.e} mod ${ALI.n}`, fields: [field({ key: 'pgp.imzadan' }, fromSig(p), 0), field({ key: 'pgp.ozetten' }, expected(p), 2)], result: r(valid(p) ? 'tuttu' : 'tutmadi') };
    }
  };

  // Anahtar tablosu: hangi adımda kimin hangi anahtarı kullanıldı.
  const use: Partial<Record<Kind, [number, string]>> = { imzala: [0, 'gizliAli'], sar: [1, 'acikBora'], coz: [1, 'gizliBora'], dogrula: [0, 'acikAli'] };
  if (changed(p) && encrypts(p)) use.saldiri = [1, 'acikBora'];
  const u = cur === null ? undefined : use[cur.kind];
  const usedBy = (row: number): Txt => (u !== undefined && u[0] === row ? { key: `pgp.kullan.${u[1]}` } : '-');
  const rows: Txt[][] = [
    ['Ali', String(ALI.n), usedBy(0)],
    ['Bora', String(BORA.n), usedBy(1)],
  ];

  const event = (): Txt | null => {
    if (cur === null) return null;
    const key = cur.kind === 'saldiri' ? `pgp.ev.saldiri.${p.saldirgan}.${encrypts(p) ? 'sifreli' : 'acik'}` : cur.kind === 'dogrula' ? `pgp.ev.dogrula.${valid(p) ? 'evet' : 'hayir'}` : cur.kind === 'coz' ? `pgp.ev.coz.${wire.from}` : `pgp.ev.${cur.kind}`;
    return { key, vars: v };
  };

  return {
    owners: ['0', 'ali', 'bora', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'pgp.tablo' },
      cols: [{ key: 'pgp.sahip' }, 'n', { key: 'pgp.kullanilan' }],
      rows,
      hit: u === undefined ? null : u[0],
      mark: u === undefined ? null : curMark,
      note: cur === null ? null : { key: `pgp.not.${p.koruma}` },
    },
    memory: {
      title: { key: 'pgp.bellek' },
      rows: [
        { label: 'Ali', cells: aliRow },
        { label: { key: 'pgp.hat' }, cells: wireRow },
        { label: 'Bora', cells: boraRow },
      ],
    },
    trace: {
      slots: 9,
      items: s.slice(0, k).map((x) => ({ text: { key: `pgp.chip.${x.kind}` }, mark: x === cur ? curMark : x.kind === 'saldiri' || x.kind === 'coz' || x.kind === 'dogrula' ? markOf(x.kind) : null })),
      stats: k === 0 ? [] : [{ key: 'pgp.sayac', vars: { n: k, t: s.length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `pgp.bitti.${o}`, vars: v } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const pgpDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'koruma', options: PROTECTIONS },
    { key: 'saldirgan', options: ATTACKERS },
  ],
  cell: cellOf,
};
