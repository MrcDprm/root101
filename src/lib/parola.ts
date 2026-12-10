import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Parola saklama. Sunucu parolayı doğrulamak için bir şey saklar ve veritabanı bir gün sızabilir. Saklama yolu
// saldırganın işini belirler:
// düz metin: parola açıkta, okumak yeter.
// hash, SHA-256: aynı parolanın hash'i aynıdır; saldırgan yaygın parolaların hash'lerini önceden hesaplamış bir
//   tabloda arar ve anında bulur.
// tuzlu hash: her kullanıcıya rastgele bir tuz; aynı parolalar farklı görünür, hazır tablo işe yaramaz. Ama SHA-256
//   hızlıdır, saldırgan her kişi için tahminleri yine çok hızlı dener.
// yavaş hash, PBKDF2: tuz ve 600.000 tur; her tahmin pahalıdır. Zayıf parola yine düşer, güçlü parola dayanır.
// Değerler tarayıcının Web Crypto arayüzüyle gerçekten hesaplanır; kırılma süreleri yaklaşık tahmindir.

export const METHODS = ['duz', 'hash', 'tuz', 'yavas'] as const;
export type Method = (typeof METHODS)[number];
export const USERS = ['ayse', 'mehmet', 'zeynep', 'deniz'] as const;
export type User = (typeof USERS)[number];
// Deniz'in seçebileceği parolalar; diğerlerinin parolası sabittir.
export const DENIZ_OPTIONS = ['istanbul', 'Istanbul2024!', 'mavi-kedi-tren-elma', 'Xq7#pL2!vR9$'] as const;
export type DenizPassword = (typeof DENIZ_OPTIONS)[number];
const FIXED: Readonly<Record<Exclude<User, 'deniz'>, string>> = { ayse: '123456', mehmet: '123456', zeynep: 'galatasaray1905' };
export const passwordOf = (u: User, deniz: DenizPassword) => (u === 'deniz' ? deniz : FIXED[u]);

// Saldırganın bir parolayı bulana kadar yapacağı yaklaşık deneme sayısı. Sözlükteki yaygın parolalar en başta denenir;
// kelime, yıl ve simge eklemeleri kurallarla üretilir; rastgele dört kelime 7.776 kelimelik listeden, rastgele 12 karakter
// 94 karakterden seçilir ve ortalamada alanın yarısı taranır.
export const GUESSES: Readonly<Record<string, number>> = {
  '123456': 1,
  istanbul: 2e3,
  galatasaray1905: 5e4,
  'Istanbul2024!': 5e7,
  'mavi-kedi-tren-elma': 7776 ** 4 / 2,
  'Xq7#pL2!vR9$': 94 ** 12 / 2,
};
// Tek güçlü ekran kartıyla yaklaşık deneme hızları, saniyede: SHA-256 ve 600.000 turluk PBKDF2-HMAC-SHA256.
export const SPEED = { fast: 2e10, slow: 1e4 } as const;
// Hazır tablo, tuzsuz hash'lerde bu kadar yaygın parolayı kapsar.
export const TABLE_LIMIT = 1e9;
export const ITERATIONS = 600_000;
// Her kullanıcının tuzu: kayıt sırasında rastgele üretilmiş 16 bayt. Benzetimde sabittir ki değerler tekrarlansın.
export const SALTS: Readonly<Record<User, string>> = {
  ayse: '3f9a1c7e5b2d4a608e1f0c3b7d9a2e54',
  mehmet: 'c41d8e2a9b7f03566a2e9d1c4b8f7e03',
  zeynep: '7e2b95d0c3a1f8462d9c0e7b5a3f1864',
  deniz: '19f6a3e8d2c5b0747a1e3d9c6b2f8051',
};

export type Bucket = 'aninda' | 'saniyeler' | 'dakikalar' | 'saatler' | 'gunler' | 'aylar' | 'yillar' | 'binlerce-yil' | 'milyonlarca-yil';
const YEAR = 365 * 86400;
export const bucketOf = (s: number): Bucket =>
  s < 1
    ? 'aninda'
    : s < 60
      ? 'saniyeler'
      : s < 3600
        ? 'dakikalar'
        : s < 86400
          ? 'saatler'
          : s < 30 * 86400
            ? 'gunler'
            : s < YEAR
              ? 'aylar'
              : s < 1000 * YEAR
                ? 'yillar'
                : s < 1e6 * YEAR
                  ? 'binlerce-yil'
                  : 'milyonlarca-yil';
// Kırılma: açıkta, hazır tabloda ya da yaklaşık bir sürede.
export type Crack = { readonly kind: 'acik' } | { readonly kind: 'tablo' } | { readonly kind: 'sure'; readonly seconds: number; readonly bucket: Bucket };
export function crack(method: Method, password: string): Crack {
  const n = GUESSES[password];
  if (n === undefined) throw new Error(`Parolanın deneme sayısı yok: ${password}`);
  if (method === 'duz') return { kind: 'acik' };
  if (method === 'hash' && n <= TABLE_LIMIT) return { kind: 'tablo' };
  const seconds = n / (method === 'yavas' ? SPEED.slow : SPEED.fast);
  return { kind: 'sure', seconds, bucket: bucketOf(seconds) };
}
// Saldırganın işi bir yıldan kısa sürüyorsa parola düşmüş sayılır.
export const fallen = (c: Crack) => c.kind !== 'sure' || c.seconds < YEAR;

export interface Params {
  readonly method: Method;
  readonly deniz: DenizPassword;
}
export const DEFAULTS: Params = { method: 'duz', deniz: 'Istanbul2024!' };
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((method) => DENIZ_OPTIONS.map((deniz) => ({ method, deniz })));

// Web Crypto ile saklanan değer. Hash ve tuzlu hash SHA-256'dır; tuz baytları parolanın önüne eklenir. Yavaş hash
// PBKDF2-HMAC-SHA256, 600.000 tur ve 32 bayt çıktıdır.
const hexOf = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const bytesOf = (hex: string) => new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
export async function storedValue(method: Method, user: User, password: string): Promise<string> {
  const subtle = globalThis.crypto.subtle;
  const pw = new TextEncoder().encode(password);
  if (method === 'duz') return password;
  if (method === 'hash') return hexOf(await subtle.digest('SHA-256', pw));
  const salt = bytesOf(SALTS[user]);
  if (method === 'tuz') return `${SALTS[user]}$${hexOf(await subtle.digest('SHA-256', new Uint8Array([...salt, ...pw])))}`;
  const key = await subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
  return `pbkdf2$${ITERATIONS}$${SALTS[user]}$${hexOf(bits)}`;
}
// Sahnede gösterilen kısa biçim: tuz kısaltılır, sonra metin sığdığı kadar yazılır.
export function shortValue(method: Method, stored: string, max: number): string {
  const parts = stored.split('$');
  const view =
    method === 'tuz' ? `${parts[0]!.slice(0, 6)}…$${parts[1]}` : method === 'yavas' ? `${parts[1]}$${parts[2]!.slice(0, 4)}…$${parts[3]}` : stored;
  return [...view].length <= max ? view : `${[...view].slice(0, max - 1).join('')}…`;
}
export const valueKey = (method: Method, user: User, password: string) => `${method}:${user}:${password}`;

// Sahnede ne görünür: boş veritabanı, saklanan değerler ya da sızıntıdan sonra saldırganın sonuçları.
export type Show = 'bos' | 'sakla' | 'saldiri';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: DEFAULTS },
  { id: 'duz', show: 'saldiri', p: DEFAULTS },
  { id: 'hash', show: 'saldiri', p: { ...DEFAULTS, method: 'hash' } },
  { id: 'tuz', show: 'saldiri', p: { ...DEFAULTS, method: 'tuz' } },
  { id: 'yavas', show: 'saldiri', p: { ...DEFAULTS, method: 'yavas' } },
  { id: 'guclu', show: 'saldiri', p: { method: 'yavas', deniz: 'mavi-kedi-tren-elma' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'sakla', show: 'sakla', p },
  { id: 'saldiri', show: 'saldiri', p },
];

export const STEP_MS = 4000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
// Satırlar sırayla dolar: k. kişinin saklanan değeri ve saldırganın onun için bulduğu sonuç bu anlarda görünür.
export const rowAt = (k: number) => 0.1 + k * 0.08;
export const resultAt = (k: number) => 0.5 + k * 0.1;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly fade: number;
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  if (step === 0) return { step, stage, fade: 1, q: 1 };
  return { step, stage, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.95 - FADE)) };
}

export interface ParolaLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Yöntem düğmeleri: sol, üst, yükseklik ve aralık; genişlik yazıdan gelir.
  readonly chips: readonly [number, number, number, number];
  // Kutular: x0, x1, y0, y1.
  readonly db: readonly [number, number, number, number];
  readonly attacker: readonly [number, number, number, number];
  readonly card: readonly [number, number, number, number];
  // Veritabanında kullanıcı sütununun genişliği ve satır aralığı.
  readonly userCol: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const PAROLA_WIDE: ParolaLayout = {
  width: 600,
  height: 400,
  font: 13,
  chips: [14, 12, 26, 8],
  db: [14, 384, 50, 250],
  attacker: [396, 586, 50, 250],
  card: [14, 586, 262, 360],
  userCol: 70,
  lineH: 30,
  pad: 10,
  footY: 384,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const PAROLA_NARROW: ParolaLayout = {
  width: 400,
  height: 274,
  font: 11,
  chips: [8, 6, 20, 6],
  db: [8, 228, 32, 172],
  attacker: [236, 392, 32, 172],
  card: [8, 392, 180, 248],
  userCol: 56,
  lineH: 22,
  pad: 7,
  footY: 266,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Kutudaki satırların y'si: başlık ve altındaki k. satır.
export const rowY = (v: ParolaLayout, box: readonly [number, number, number, number], k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Veritabanı değer sütununa sığan karakter sayısı; değerler eş aralıklı yazıyla, bir boy küçük yazılır.
export const valueChars = (v: ParolaLayout) => Math.floor((v.db[1] - v.db[0] - 2 * v.pad - v.userCol) / ((v.font - 2) * 0.6));
// Deneme sayısının on üzeri kaçı olduğu; kartta 10 üzeri bu sayı yazılır.
export const exponentOf = (password: string) => Math.floor(Math.log10(GUESSES[password] ?? 1));

// Deneyin adım metinleri; anahtarlar src/i18n/parola-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  if (stage.show === 'sakla') return { title: part(`m-${p.method}`), body: [part(`yontem-${p.method}`), part('deniz', { s: `@pw-${p.deniz}` })] };
  const body = USERS.map((u) => {
    const c = crack(p.method, passwordOf(u, p.deniz));
    return c.kind === 'sure' ? part('k-sure', { g: `@g-${u}`, b: `@b-${c.bucket}` }) : part(`k-${c.kind}`, { g: `@g-${u}` });
  });
  const down = USERS.filter((u) => fallen(crack(p.method, passwordOf(u, p.deniz)))).length;
  body.push(part(down === USERS.length ? 'hepsi-duser' : 'ozet', { n: down }));
  return { title: part('b-saldiri'), body };
}

export interface ParolaLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ParolaLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
