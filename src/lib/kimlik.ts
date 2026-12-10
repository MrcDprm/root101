import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Kimlik doğrulama ve yetkilendirme. Kimlik doğrulama sen kimsin sorusudur: giriş sunucusu parolaya, ikinci adım
// açıksa telefona gelen koda bakar ve geçen kişiye bir oturum çerezi verir. Yetkilendirme ne yapabilirsin sorusudur:
// uygulama her istekte çerezden hesabı ve rolünü bulur, rol o işleme izinliyse 200, değilse 403 döner. Çerez yoksa
// kimlik doğrulanmamıştır ve uygulama 401 döner.
//
// Üç kişi Ayşe'nin hesabına girmeye çalışır: Ayşe doğru parolayı bilir ve telefonu yanındadır; saldırgan Ayşe'nin
// çalınmış parolasını bilir ama telefonu yoktur; tahminci parolayı bilmez.

export const PEOPLE = ['ayse', 'saldirgan', 'tahminci'] as const;
export type Person = (typeof PEOPLE)[number];
export const ROLES = ['okuyucu', 'editor', 'yonetici'] as const;
export type Role = (typeof ROLES)[number];
export const ACTIONS = ['oku', 'duzenle', 'sil'] as const;
export type Action = (typeof ACTIONS)[number];
// Rollerin izinleri: okuyucu yalnız okur, editör düzenler de, yönetici kullanıcı da siler.
export const PERMS: Readonly<Record<Role, readonly Action[]>> = {
  okuyucu: ['oku'],
  editor: ['oku', 'duzenle'],
  yonetici: ['oku', 'duzenle', 'sil'],
};
export const allowed = (role: Role, action: Action) => PERMS[role].includes(action);

export interface Params {
  readonly who: Person;
  // İkinci adım, yani telefona gelen kod, açık mı.
  readonly mfa: boolean;
  // Ayşe'nin hesabının rolü; hesaba kim girerse bu rolle iş yapar.
  readonly role: Role;
  readonly action: Action;
}
// Kişinin elindeki parola ve telefon.
export const PASSWORD: Readonly<Record<Person, 'dogru' | 'calinti' | 'yanlis'>> = { ayse: 'dogru', saldirgan: 'calinti', tahminci: 'yanlis' };
export const hasPhone = (who: Person) => who === 'ayse';

export type Check = 'gecti' | 'gecmedi' | 'kapali' | 'sorulmadi';
export type Status = 'izin' | 'yasak' | 'oturumsuz';
export const STATUS_CODE: Readonly<Record<Status, number>> = { izin: 200, yasak: 403, oturumsuz: 401 };
export interface Outcome {
  // Parola adımı: çalınmış parola da doğru paroladır, sunucu kimin gönderdiğini bilemez.
  readonly f1: Check;
  // Kod adımı: kapalıysa kapali, parola geçmediyse sorulmadi.
  readonly f2: Check;
  readonly session: boolean;
  readonly status: Status;
}
export function outcome(p: Params): Outcome {
  const f1: Check = PASSWORD[p.who] === 'yanlis' ? 'gecmedi' : 'gecti';
  const f2: Check = !p.mfa ? 'kapali' : f1 === 'gecmedi' ? 'sorulmadi' : hasPhone(p.who) ? 'gecti' : 'gecmedi';
  const session = f1 === 'gecti' && f2 !== 'gecmedi';
  const status: Status = !session ? 'oturumsuz' : allowed(p.role, p.action) ? 'izin' : 'yasak';
  return { f1, f2, session, status };
}

export const ALL_PARAMS: readonly Params[] = PEOPLE.flatMap((who) =>
  [false, true].flatMap((mfa) => ROLES.flatMap((role) => ACTIONS.map((action) => ({ who, mfa, role, action })))),
);

// Sahnede ne olur: hiçbir şey, giriş denemesi ya da girişten sonra uygulamaya bir istek.
export type Show = 'bos' | 'giris' | 'istek';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const AYSE: Params = { who: 'ayse', mfa: false, role: 'editor', action: 'oku' };
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: AYSE },
  { id: 'parola', show: 'giris', p: AYSE },
  { id: 'calinti', show: 'giris', p: { ...AYSE, who: 'saldirgan' } },
  { id: 'ikinci-adim', show: 'giris', p: { ...AYSE, mfa: true } },
  { id: 'engel', show: 'giris', p: { ...AYSE, who: 'saldirgan', mfa: true } },
  { id: 'yetki', show: 'istek', p: { ...AYSE, mfa: true, action: 'sil' } },
  { id: 'oturumsuz', show: 'istek', p: { ...AYSE, who: 'tahminci', mfa: true } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'giris', show: 'giris', p },
  { id: 'istek', show: 'istek', p },
];

export const STEP_MS = 4000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// Bir adımın içinde sıra: paket yola çıkar, parola satırı, kod satırı, sonuç. Değerler adımın ilerleyişidir, 0 ile 1 arası.
export const TRAVEL = 0.35;
export const F1_AT = 0.4;
export const F2_AT = 0.62;
export const RESULT_AT = 0.85;
export const FADE = 0.12;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly fade: number;
  // Adımın içindeki ilerleyiş, 0 ile 1 arası; kurulumda 1.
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

// Sahne o anda neyi gösterir. Giriş adımında satırlar sırayla dolar; istek adımında giriş bitmiştir ve istek sırayla
// ilerler. Boş adımda hiçbir satır dolmaz.
export function visible(show: Show, q: number) {
  const login = show === 'istek' ? 1 : show === 'giris' ? q : 0;
  const req = show === 'istek' ? q : 0;
  return {
    loginPacket: show === 'giris' && q < TRAVEL ? q / TRAVEL : null,
    f1: login >= F1_AT,
    f2: login >= F2_AT,
    result: login >= RESULT_AT,
    reqPacket: show === 'istek' && q < TRAVEL ? q / TRAVEL : null,
    target: req >= F1_AT,
    status: req >= RESULT_AT,
  };
}

export interface KimlikLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1.
  readonly person: readonly [number, number, number, number];
  readonly auth: readonly [number, number, number, number];
  readonly app: readonly [number, number, number, number];
  // Kutulardaki satır aralığı ve kutu içi boşluk.
  readonly lineH: number;
  readonly pad: number;
  // Kişi çiziminin boyu; kartın satırları onun altından başlar.
  readonly fig: number;
  readonly footY: number;
}
export const KIMLIK_WIDE: KimlikLayout = {
  width: 600,
  height: 400,
  font: 13,
  person: [14, 196, 40, 356],
  auth: [250, 586, 40, 170],
  app: [250, 586, 190, 356],
  lineH: 25,
  pad: 10,
  fig: 28,
  footY: 384,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const KIMLIK_NARROW: KimlikLayout = {
  width: 400,
  height: 286,
  font: 11,
  person: [8, 116, 26, 252],
  auth: [160, 392, 26, 110],
  app: [160, 392, 122, 252],
  lineH: 18,
  pad: 7,
  fig: 16,
  footY: 274,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Kişi kartındaki satırların y'si: ad, hesap, rol, parola, telefon ve çerez.
export const personRows = (v: KimlikLayout) => {
  const step = v.font + (v.width < 500 ? 5 : 9);
  // Ad çizimin omuz çizgisinin altından başlar.
  const top = v.person[2] + v.fig * 2.95 + v.font + 4;
  return { name: top, account: top + step, role: top + 2 * step, password: top + 3 * step, phone: top + 4 * step, cookie: top + 5.6 * step };
};
// Kutulardaki satırların y'si: başlık ve altındaki k. satır.
export const rowY = (v: KimlikLayout, box: readonly [number, number, number, number], k: number) => box[2] + v.pad + v.font + k * v.lineH;

// Deneyin adım metinleri; anahtarlar src/i18n/kimlik-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'giris') {
    const body: TextPart[] = [part(`p-${p.who}`)];
    if (o.f1 === 'gecti') body.push(part(o.f2 === 'kapali' ? 'kod-kapali' : o.f2 === 'gecti' ? 'kod-gecer' : 'kod-durur'));
    body.push(part(!o.session ? 'red' : p.who === 'ayse' ? 'oturum' : 'oturum-saldirgan'));
    return { title: part('b-giris'), body };
  }
  const vars = { w: `@${p.who}`, a: `@a-${p.action}`, r: `@r-${p.role}` };
  if (!o.session) return { title: part('b-istek'), body: [part('istek-oturumsuz', vars), part('fark')] };
  return {
    title: part('b-istek'),
    body: [part('istek', vars), part(o.status === 'yasak' ? 'yasak' : p.who === 'ayse' ? 'izin' : 'izin-saldirgan', vars)],
  };
}

export interface KimlikLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): KimlikLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
