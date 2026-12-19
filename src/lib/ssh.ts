import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { digest16, type Key } from './imza.ts';
import { modPow } from './rsa.ts';

// SSH ve araya giren saldırgan: kullanıcı sunucu.com'a bağlanır, saldırgan her iki tarafla ayrı bir SSH oturumu açar ve
// kullanıcıya kendi anahtarını gösterir. Ana bilgisayar anahtarı anahtar değişiminin cevabıyla, oturumun imzasıyla birlikte
// gelir; denetim kanal kurulduktan sonra, kimlik gönderilmeden önce yapılır. İstemci sunucunun anahtarını known_hosts dosyasında tutuyorsa parmak izi tutmaz ve
// bağlantı durur. Kayıt yoksa kullanıcı gelen parmak izini denetlemeden kabul eder; parolayla girerse parola şifreli kanalın
// ucundaki saldırgana gider ve saldırgan onunla sunucuya girer. Anahtarla girerse istemci kendi oturumunun kimliğini imzalar;
// saldırganın sunucuyla açtığı oturumun kimliği farklı olduğu için sunucu imzayı reddeder.

export const RECORDS = ['kayitli', 'ilk'] as const;
export type KnownHosts = (typeof RECORDS)[number];
export const AUTHS = ['parola', 'anahtar'] as const;
export type Auth = (typeof AUTHS)[number];
export type Params = { readonly kayit: KnownHosts; readonly kimlik: Auth };
export const ALL_PARAMS: readonly Params[] = RECORDS.flatMap((kayit) => AUTHS.map((kimlik) => ({ kayit, kimlik })));

export const HOST = 'sunucu.com';
export const PASSWORD = 'Deniz2026';
// Kullanıcının anahtarı RSA konusundaki büyük anahtar, 53 × 61.
export const USER_KEY: Key = { n: 3233, e: 17, d: 2753 };
// Parmak izi: ana bilgisayar anahtarının SHA-256 özetinin ilk 16 biti, onaltılık.
export const fingerprint = (name: string) => `SHA256:${digest16(name).toString(16).padStart(4, '0')}`;
export const SERVER_FP = fingerprint('sunucu.com ana anahtar');
export const ATTACKER_FP = fingerprint('saldirgan ana anahtar');
// İki oturumun kimliği: istemci ile saldırgan, saldırgan ile sunucu. Anahtar değişiminden türer, burada kısaltılmış.
export const CLIENT_SESSION = digest16('istemci-saldirgan oturumu') % USER_KEY.n;
export const SERVER_SESSION = digest16('saldirgan-sunucu oturumu') % USER_KEY.n;
export const signature = () => modPow(CLIENT_SESSION, USER_KEY.d, USER_KEY.n);
export const opened = () => modPow(signature(), USER_KEY.e, USER_KEY.n);

export type Kind = 'baglan' | 'anahtar' | 'denetle' | 'sor' | 'kanal' | 'parola' | 'imza' | 'giris';
export interface Step {
  readonly kind: Kind;
}
export function simulate(p: Params): Step[] {
  const kinds: Kind[] = p.kayit === 'kayitli' ? ['baglan', 'kanal', 'anahtar', 'denetle'] : ['baglan', 'kanal', 'anahtar', 'sor', p.kimlik === 'parola' ? 'parola' : 'imza', 'giris'];
  return kinds.map((kind) => ({ kind }));
}
export type Outcome = 'uyari' | 'parola' | 'red';
export const outcomeOf = (p: Params): Outcome => (p.kayit === 'kayitli' ? 'uyari' : p.kimlik === 'parola' ? 'parola' : 'red');

const P = (kayit: KnownHosts, kimlik: Auth): Params => ({ kayit, kimlik });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('kayitli', 'parola') },
  { id: 'uyari', show: 'calisma', p: P('kayitli', 'parola') },
  { id: 'ilk', show: 'calisma', p: P('ilk', 'parola') },
  { id: 'anahtar', show: 'calisma', p: P('ilk', 'anahtar') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = () => ({ h: HOST, f: SERVER_FP, g: ATTACKER_FP, w: PASSWORD, a: CLIENT_SESSION, b: SERVER_SESSION, s: signature() });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars();
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.kayit}`, v), part(`hazir-${p.kimlik}`)] };
  const body = [part(`sonuc-${outcomeOf(p)}`, v)];
  if (p.kayit === 'kayitli') body.push(part(`sonuc-kayitli-${p.kimlik}`));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Kırmızı: saldırgana bir şey geçti. Sarı: denetlenmeden kabul edilen anahtar. Yeşil: saldırıyı durduran denetim; tutmayan
// parmak izi de, reddedilen imza da.
const markOf = (kind: Kind, p: Params): Mark => {
  if (kind === 'denetle') return 'ok';
  if (kind === 'sor') return 'miss';
  if (kind === 'parola') return 'trap';
  if (kind === 'giris') return p.kimlik === 'parola' ? 'trap' : 'ok';
  return null;
};

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const did = (kind: Kind) => s.slice(0, k).some((x) => x.kind === kind);
  const curMark = cur === null ? null : (markOf(cur.kind, p) ?? 'new');
  const sig = signature();

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'ssh.baslik' };
    const r = (key: string): Txt => ({ key: `ssh.sonuc.${key}` });
    if (cur === null) return { title, op: `ssh ${HOST}`, fields: [field({ key: 'ssh.hedef' }, HOST, 0), field('port', '22', 2)], result: null, mark: null };
    const base = { title, mark: curMark };
    switch (cur.kind) {
      case 'baglan':
        return { ...base, op: `ssh ${HOST}`, fields: [field({ key: 'ssh.hedef' }, HOST, 0), field('port', '22', 2)], result: r('baglan') };
      case 'anahtar':
        return { ...base, op: { key: 'ssh.opAnahtar' }, fields: [field({ key: 'ssh.gelen' }, ATTACKER_FP, 0)], result: r('anahtar') };
      case 'denetle':
        return { ...base, op: 'known_hosts', fields: [field({ key: 'ssh.kayitli' }, SERVER_FP.slice(7), 0), field({ key: 'ssh.gelen' }, ATTACKER_FP.slice(7), 2)], result: r('denetle') };
      case 'sor':
        return { ...base, op: { key: 'ssh.opSor' }, fields: [field({ key: 'ssh.gelen' }, ATTACKER_FP, 0), field({ key: 'ssh.cevap' }, 'yes', 2)], result: r('sor') };
      case 'kanal':
        return { ...base, op: 'Diffie-Hellman', fields: [field({ key: 'ssh.oturum' }, String(CLIENT_SESSION), 0)], result: r('kanal') };
      case 'parola':
        return { ...base, op: { key: 'ssh.opParola' }, fields: [field({ key: 'ssh.parola' }, PASSWORD, 0)], result: r('parola') };
      case 'imza':
        return { ...base, op: `${CLIENT_SESSION}^${USER_KEY.d} mod ${USER_KEY.n}`, fields: [field({ key: 'ssh.oturum' }, String(CLIENT_SESSION), 0), field({ key: 'ssh.imza' }, String(sig), 2)], result: r('imza') };
      case 'giris':
        return p.kimlik === 'parola'
          ? { ...base, op: { key: 'ssh.opGiris' }, fields: [field({ key: 'ssh.parola' }, PASSWORD, 0)], result: r('girisParola') }
          : { ...base, op: `${sig}^${USER_KEY.e} mod ${USER_KEY.n}`, fields: [field({ key: 'ssh.imzadan' }, String(opened()), 0), field({ key: 'ssh.sunucuOturum' }, String(SERVER_SESSION), 2)], result: r('girisAnahtar') };
    }
  };

  // İki oturum: istemci ile saldırgan, saldırgan ile sunucu. Kimlikler kanal kurulunca görünür.
  const rows: Txt[][] = [
    [{ key: 'ssh.hat.ic' }, did('kanal') ? String(CLIENT_SESSION) : '-', did('anahtar') ? ATTACKER_FP : '-'],
    [{ key: 'ssh.hat.dis' }, did('kanal') ? String(SERVER_SESSION) : '-', SERVER_FP],
  ];
  const hitRow = cur === null ? null : cur.kind === 'giris' ? 1 : cur.kind === 'baglan' ? null : 0;

  const empty: MemCell = { w: 1, text: '', owner: null, mark: null };
  const knownCells: MemCell[] =
    p.kayit === 'kayitli'
      ? [{ w: 1, text: HOST, owner: null, mark: null }, { w: 2, text: SERVER_FP, owner: 2, mark: cur?.kind === 'denetle' ? 'ok' : null }]
      : did('sor')
        ? [{ w: 1, text: HOST, owner: null, mark: null }, { w: 2, text: ATTACKER_FP, owner: 3, mark: 'miss' }]
        : [{ w: 1, text: { key: 'ssh.bos' }, owner: null, mark: null }, { w: 2, text: '', owner: null, mark: null }];
  const ownCells: MemCell[] = [
    { w: 1, text: { key: `ssh.kimlikAdi.${p.kimlik}` }, owner: 1, mark: null },
    { w: 2, text: p.kimlik === 'parola' ? PASSWORD : `n = ${USER_KEY.n}, d = ${USER_KEY.d}`, owner: 1, mark: null },
  ];
  const stolen: MemCell[] =
    did('parola')
      ? [{ w: 1, text: { key: 'ssh.kimlikAdi.parola' }, owner: 3, mark: 'trap' }, { w: 2, text: PASSWORD, owner: 3, mark: 'trap' }]
      : did('imza')
        ? [{ w: 1, text: { key: 'ssh.imza' }, owner: 3, mark: null }, { w: 2, text: `s = ${sig}`, owner: 3, mark: did('giris') ? 'ok' : null }]
        : [empty, { ...empty, w: 2 }];

  const event = (): Txt | null => {
    if (cur === null) return null;
    const key = cur.kind === 'giris' ? `ssh.ev.giris.${p.kimlik}` : `ssh.ev.${cur.kind}`;
    return { key, vars: vars() };
  };

  return {
    owners: ['0', 'istemci', 'sunucu', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'ssh.tablo' },
      cols: [{ key: 'ssh.hat.baslik' }, { key: 'ssh.oturum' }, { key: 'ssh.anahtar' }],
      rows,
      hit: hitRow,
      mark: hitRow === null ? null : curMark,
      note: cur === null ? null : { key: `ssh.not.${p.kayit}` },
    },
    memory: {
      title: { key: 'ssh.bellek' },
      rows: [
        { label: { key: 'ssh.bilinen' }, cells: knownCells },
        { label: { key: 'ssh.kullanici' }, cells: ownCells },
        { label: { key: 'ssh.saldirgan' }, cells: stolen },
      ],
    },
    trace: {
      slots: 6,
      items: s.slice(0, k).map((x) => ({ text: { key: `ssh.chip.${x.kind}` }, mark: x === cur ? curMark : markOf(x.kind, p) })),
      stats: k === 0 ? [] : [{ key: 'ssh.sayac', vars: { n: k, t: s.length } }],
    },
    time: k,
    event: event(),
    summary: done ? { key: `ssh.bitti.${outcomeOf(p)}`, vars: vars() } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: outcomeOf(p) });

export const sshDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'kayit', options: RECORDS },
    { key: 'kimlik', options: AUTHS },
  ],
  cell: cellOf,
};
