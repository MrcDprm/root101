import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, shownTicks, type Said, type Stage } from './kol.ts';
import type { Mark, MemCell, MemFrame, MemTopicDef, Txt } from './bellek.ts';
import { hexOf, hmacSha256, sha256, utf8 } from './sha256.ts';

// Oltalama ve giriş yöntemleri. Sahte site ya yalnız yazılanı kaydeder ve saldırgan sonra dener, ya da araya girip her
// şeyi o anda gerçek siteye iletir. Parola iki durumda da işe yarar. Telefondaki kod 30 saniyede bir değişir: sonradan
// denenen kod eskimiştir, anında iletilen kod geçerlidir. Güvenlik anahtarı, kaydedildiği alan adı için imza atar;
// sahte alan adı için kaydı olmadığından ortada iletilecek bir imza oluşmaz.

export const LOGINS = ['parola', 'kod', 'anahtar'] as const;
export type Login = (typeof LOGINS)[number];
export const SITES = ['form', 'araci'] as const;
export type Site = (typeof SITES)[number];
export type Params = { readonly giris: Login; readonly site: Site };
export const ALL_PARAMS: readonly Params[] = LOGINS.flatMap((giris) => SITES.map((site) => ({ giris, site })));

export const REAL = 'banka.com';
// .example, belgelerdeki örnekler için ayrılmış uzantıdır; gerçek bir siteye gitmez.
export const FAKE = 'banka-giris.example';
export const PASSWORD = 'Deniz.2024';
// Zamana bağlı tek kullanımlık kod, RFC 6238: sayaç, geçen sürenin 30 saniyelik dilim numarasıdır. HMAC'in son dört
// bitinin gösterdiği yerden dört bayt alınır, ilk bit atılır, son altı basamak koddur.
export const WINDOW = 30;
const SECRET = utf8('banka ile telefonun ortak anahtarı');
export function codeAt(seconds: number): string {
  let c = Math.floor(seconds / WINDOW);
  const counter = Array.from({ length: 8 }, () => 0);
  for (let i = 7; i >= 0; i--) {
    counter[i] = c % 256;
    c = Math.floor(c / 256);
  }
  const mac = hmacSha256(SECRET, counter);
  const at = mac.at(-1)! & 15;
  const n = ((mac[at]! & 127) * 2 ** 24 + mac[at + 1]! * 2 ** 16 + mac[at + 2]! * 2 ** 8 + mac[at + 3]!) % 1_000_000;
  return String(n).padStart(6, '0');
}
// Kurbanın kodu yazdığı an, 14.00.05; aracı 2 saniye, form 10 dakika sonra dener.
export const TYPED_AT = 14 * 3600 + 5;
export const DELAY: Record<Site, number> = { form: 600, araci: 2 };
export const typedCode = () => codeAt(TYPED_AT);
export const validCode = (site: Site) => codeAt(TYPED_AT + DELAY[site]);
// Güvenlik anahtarındaki kayıtlar: alan adı ve o ad için üretilmiş anahtar.
export const KEYRING: Readonly<Record<string, string>> = { [REAL]: hexOf(sha256(utf8(`anahtar|${REAL}`))).slice(0, 8) };
export const signFor = (domain: string): string | null => KEYRING[domain] ?? null;

export type Kind = 'posta' | 'tikla' | 'parola' | 'ikinci' | 'giris';
export const KINDS: readonly Kind[] = ['posta', 'tikla', 'parola', 'ikinci', 'giris'];
export type Verdict = 'girdi' | 'eskikod' | 'imzayok';
export function verdictOf(p: Params): Verdict {
  if (p.giris === 'parola') return 'girdi';
  if (p.giris === 'kod') return typedCode() === validCode(p.site) ? 'girdi' : 'eskikod';
  // Tarayıcı güvenlik anahtarına bulunduğu sitenin adını verir; iki tür sahte sitede de bu ad FAKE'tir.
  return signFor(FAKE) === null ? 'imzayok' : 'girdi';
}
// İkinci adımı olmayan girişte o adım atlanır.
export const simulate = (p: Params): Kind[] => KINDS.filter((x) => x !== 'ikinci' || p.giris !== 'parola');

const P = (giris: Login, site: Site): Params => ({ giris, site });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('parola', 'form') },
  { id: 'parola', show: 'calisma', p: P('parola', 'form') },
  { id: 'kod', show: 'calisma', p: P('kod', 'form') },
  { id: 'araci', show: 'calisma', p: P('kod', 'araci') },
  { id: 'anahtar', show: 'calisma', p: P('anahtar', 'araci') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const vars = (p: Params) => ({ r: REAL, f: FAKE, w: PASSWORD, c: typedCode(), y: validCode(p.site), d: DELAY.form / 60, s: WINDOW });
export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  const v = vars(p);
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', v), part(`hazir-${p.giris}`, v), part(`hazir-${p.site}`, v)] };
  return { title: part('b-calisma'), body: [part(p.giris === 'kod' ? `sonuc-kod-${p.site}` : `sonuc-${p.giris}`, v)] };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

// Tıklama ve çalınan bilgi sarı; saldırganın girişi kırmızı, girememesi ve imzanın oluşmaması yeşil.
export function markOf(kind: Kind, p: Params): Mark {
  if (kind === 'posta') return null;
  if (kind === 'giris') return verdictOf(p) === 'girdi' ? 'trap' : 'ok';
  if (kind === 'ikinci' && p.giris === 'anahtar') return 'ok';
  return 'miss';
}

export function frame(stage: Stage<Params>, q: number): MemFrame {
  const p = stage.p;
  const s = simulate(p);
  const k = shownTicks(stage.show, s.length, q);
  const cur = k > 0 ? s[k - 1]! : null;
  const done = stage.show === 'calisma' && k === s.length;
  const curMark = cur === null ? null : (markOf(cur, p) ?? 'new');
  const did = (kind: Kind) => s.slice(0, k).includes(kind);
  const verdict = verdictOf(p);

  const field = (name: Txt, value: string, tone: 0 | 1 | 2) => ({ name, value, tone });
  const addr = (): MemFrame['addr'] => {
    const title: Txt = { key: 'oltalama.baslik' };
    if (cur === null) return { title, op: { key: 'oltalama.bekliyor' }, fields: [field({ key: 'oltalama.alan.site' }, REAL, 0)], result: null, mark: null };
    const op: Txt = { key: `oltalama.op.${cur}` };
    switch (cur) {
      case 'posta':
      case 'tikla':
        return { title, op, fields: [field({ key: 'oltalama.alan.site' }, FAKE, 0)], result: { key: `oltalama.sonuc.${cur}` }, mark: curMark };
      case 'parola':
        return { title, op, fields: [field({ key: 'oltalama.alan.parola' }, PASSWORD, 0)], result: { key: 'oltalama.sonuc.parola' }, mark: curMark };
      case 'ikinci':
        return p.giris === 'kod'
          ? { title, op, fields: [field({ key: 'oltalama.alan.kod' }, typedCode(), 0)], result: { key: 'oltalama.sonuc.kod' }, mark: curMark }
          : { title, op, fields: [field({ key: 'oltalama.alan.site' }, FAKE, 0)], result: { key: 'oltalama.sonuc.kayityok' }, mark: curMark };
      case 'giris':
        return p.giris === 'kod'
          ? { title, op, fields: [field({ key: 'oltalama.alan.kod' }, typedCode(), 0), field({ key: 'oltalama.alan.gecerli' }, validCode(p.site), 2)], result: { key: `oltalama.sonuc.${verdict}` }, mark: curMark }
          : { title, op, fields: [field({ key: 'oltalama.alan.parola' }, PASSWORD, 0)], result: { key: `oltalama.sonuc.${verdict}` }, mark: curMark };
    }
  };

  const none: MemCell = { w: 1, text: '', owner: null, mark: null };
  // Kurbanın verdiği ve sahte sitenin eline geçen iki bilgi: parola ve ikinci adım.
  const second = (who: 'kurban' | 'sahte'): Txt => {
    if (p.giris === 'parola') return { key: 'oltalama.gerekmez' };
    if (p.giris === 'kod') return who === 'kurban' ? typedCode() : { key: 'oltalama.kod', vars: { c: typedCode() } };
    return { key: who === 'kurban' ? 'oltalama.anahtar' : 'oltalama.imzayok' };
  };
  const has2 = p.giris !== 'parola';
  const pair = (who: 'kurban' | 'sahte', owner: number, first: boolean, next: boolean, mark: Mark): MemCell[] => [
    first ? { w: 1, text: PASSWORD, owner, mark } : none,
    next ? { w: 1, text: second(who), owner: has2 && !(p.giris === 'anahtar' && who === 'sahte') ? owner : null, mark: p.giris === 'anahtar' && who === 'sahte' ? 'ok' : has2 ? mark : null } : none,
  ];
  const typed2 = has2 ? did('ikinci') : did('parola');
  const end = did('giris');
  const bankMark: Mark = end ? (verdict === 'girdi' ? 'trap' : 'ok') : null;

  return {
    owners: ['0', 'kurban', 'banka', 'saldirgan'],
    addr: addr(),
    mmu: {
      title: { key: 'oltalama.tablo' },
      cols: [{ key: 'oltalama.ne' }, { key: 'oltalama.deger' }],
      rows: [
        [{ key: 'oltalama.gercek' }, REAL],
        [{ key: 'oltalama.link' }, FAKE],
        [{ key: 'oltalama.ikinciAdim' }, { key: `oltalama.yontem.${p.giris}`, vars: { s: WINDOW } }],
      ],
      hit: cur === null ? null : cur === 'giris' ? 0 : cur === 'ikinci' ? 2 : 1,
      mark: cur === null ? null : curMark,
      note: cur === null ? null : { key: `oltalama.not.${p.site}` },
    },
    memory: {
      title: { key: 'oltalama.bellek' },
      rows: [
        { label: { key: 'oltalama.kurban' }, cells: pair('kurban', 1, did('parola'), typed2, null) },
        { label: { key: 'oltalama.sahte' }, cells: pair('sahte', 3, did('parola'), typed2, 'miss') },
        { label: { key: 'oltalama.banka' }, cells: end ? [{ w: 2, text: { key: `oltalama.karar.${verdict}` }, owner: 2, mark: bankMark }] : [{ w: 2, text: '', owner: null, mark: null }] },
      ],
    },
    trace: {
      slots: s.length,
      items: s.slice(0, k).map((x) => ({ text: { key: `oltalama.chip.${x}` }, mark: markOf(x, p) })),
      stats: cur === null ? [] : [{ key: `oltalama.sayac.${p.site}`, vars: { d: DELAY.form / 60, s: DELAY.araci } }],
    },
    time: k,
    event: cur === null ? null : { key: cur === 'ikinci' ? `oltalama.ev.ikinci.${p.giris}` : cur === 'giris' ? `oltalama.ev.giris.${verdict}` : `oltalama.ev.${cur}`, vars: { r: REAL, d: DELAY.form / 60 } },
    summary: done ? { key: `oltalama.bitti.${verdict}` } : null,
    done,
  };
}

export const cellOf = (p: Params): Said => ({ key: verdictOf(p) });

export const oltalamaDef: MemTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'giris', options: LOGINS },
    { key: 'site', options: SITES },
  ],
  cell: cellOf,
};
