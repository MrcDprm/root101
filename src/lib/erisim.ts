import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Erişim kontrol modelleri. Aynı dosyaya, bir şirketin maaş tablosuna, aynı üç kişi erişmek ister; dört model bu
// isteğe farklı yollardan karar verir.
// DAC, isteğe bağlı erişim: dosyanın sahibi bir erişim listesi tutar ve hakları kendisi dağıtır.
// MAC, zorunlu erişim: sistem dosyaya bir gizlilik etiketi, kişiye bir seviye verir. Okumak için seviye en az etiket
// kadar, yazmak için etiketle aynı olmalıdır; bu güçlü yıldız kuralıdır. Aşağı yazma yasağı bilginin aşağı sızmasını,
// yukarı yazma yasağı düşük seviyedeki birinin okuyamadığı belgeyi bozmasını önler. Sahibi bile kuralı değiştiremez.
// RBAC, rol tabanlı erişim: haklar rollere verilir, kişi rolü kadar hak taşır.
// ABAC, nitelik tabanlı erişim: kural kişinin, dosyanın ve ortamın niteliklerine bakar; saat ve yer de kuralın parçasıdır.

export const MODELS = ['dac', 'mac', 'rbac', 'abac'] as const;
export type Model = (typeof MODELS)[number];
export const USERS = ['ali', 'ece', 'can'] as const;
export type User = (typeof USERS)[number];
export const LEVELS = ['genel', 'hizmete-ozel', 'gizli', 'cok-gizli'] as const;
export type Level = (typeof LEVELS)[number];
export const ROLES = ['muhasebeci', 'stajyer', 'satisci'] as const;
export type Role = (typeof ROLES)[number];
export type Dept = 'muhasebe' | 'satis';
export type Right = 'oku' | 'yaz';
export const TIMES = ['mesai', 'gece'] as const;
export type Time = (typeof TIMES)[number];
export const PLACES = ['ofis', 'ev'] as const;
export type Place = (typeof PLACES)[number];

export interface Params {
  readonly model: Model;
  // DAC: Ali dosyayı satıştaki Can ile okuma hakkıyla paylaştı mı.
  readonly share: boolean;
  // MAC: dosyanın gizlilik etiketi.
  readonly label: Level;
  // RBAC ve ABAC: stajyer Ece muhasebeci rolüne geçti mi.
  readonly promote: boolean;
  // ABAC: isteğin saati ve yeri.
  readonly time: Time;
  readonly place: Place;
}
export interface Attrs {
  readonly role: Role;
  readonly level: Level;
  readonly dept: Dept;
  readonly owner: boolean;
}
export const attrsOf = (u: User, p: Params): Attrs =>
  u === 'ali'
    ? { role: 'muhasebeci', level: 'gizli', dept: 'muhasebe', owner: true }
    : u === 'ece'
      ? { role: p.promote ? 'muhasebeci' : 'stajyer', level: 'hizmete-ozel', dept: 'muhasebe', owner: false }
      : { role: 'satisci', level: 'gizli', dept: 'satis', owner: false };

// DAC'te Ali'nin erişim listesi: sahibi olarak kendisi okur ve yazar, Ece'ye okuma verdi; paylaşırsa Can da okur.
export const aclOf = (p: Params): Readonly<Record<User, readonly Right[]>> => ({ ali: ['oku', 'yaz'], ece: ['oku'], can: p.share ? ['oku'] : [] });
// RBAC'te rollerin hakları.
export const ROLE_RIGHTS: Readonly<Record<Role, readonly Right[]>> = { muhasebeci: ['oku', 'yaz'], stajyer: ['oku'], satisci: [] };
export const rank = (l: Level) => LEVELS.indexOf(l);

export interface Decision {
  readonly read: boolean;
  readonly write: boolean;
  // Kararın nedeni; metinde kişinin cümlesini bu seçer.
  readonly why: string;
}
export function decide(p: Params, u: User): Decision {
  const a = attrsOf(u, p);
  if (p.model === 'dac') {
    const r = aclOf(p)[u];
    return { read: r.includes('oku'), write: r.includes('yaz'), why: a.owner ? 'dac-sahip' : r.length ? 'dac-liste' : 'dac-yok' };
  }
  if (p.model === 'mac') {
    const d = rank(a.level) - rank(p.label);
    return { read: d >= 0, write: d === 0, why: d > 0 ? 'mac-ust' : d === 0 ? 'mac-esit' : 'mac-alt' };
  }
  if (p.model === 'rbac') {
    const r = ROLE_RIGHTS[a.role];
    return { read: r.includes('oku'), write: r.includes('yaz'), why: `rbac-${a.role}` };
  }
  // ABAC: okumak için muhasebe departmanı ve mesai saati; yazmak için ayrıca stajyer olmamak ve ofiste olmak.
  const dept = a.dept === 'muhasebe';
  const hours = p.time === 'mesai';
  const senior = a.role !== 'stajyer';
  const office = p.place === 'ofis';
  const read = dept && hours;
  const write = read && senior && office;
  const why = !dept ? 'abac-departman' : !hours ? 'abac-saat' : !senior ? 'abac-stajyer' : !office ? 'abac-yer' : 'abac-tam';
  return { read, write, why };
}

export const DEFAULTS: Params = { model: 'dac', share: false, label: 'gizli', promote: false, time: 'mesai', place: 'ofis' };
export const ALL_PARAMS: readonly Params[] = MODELS.flatMap((model) =>
  [false, true].flatMap((share) =>
    LEVELS.flatMap((label) =>
      [false, true].flatMap((promote) => TIMES.flatMap((time) => PLACES.map((place) => ({ model, share, label, promote, time, place })))),
    ),
  ),
);

// Sahnede ne görünür: hiçbir model, modelin kuralı ya da kural ve kararlar.
export type Show = 'bos' | 'kural' | 'karar';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: DEFAULTS },
  { id: 'dac', show: 'karar', p: DEFAULTS },
  { id: 'dac-paylasim', show: 'karar', p: { ...DEFAULTS, share: true } },
  { id: 'mac', show: 'karar', p: { ...DEFAULTS, model: 'mac' } },
  { id: 'rbac', show: 'karar', p: { ...DEFAULTS, model: 'rbac' } },
  { id: 'abac', show: 'karar', p: { ...DEFAULTS, model: 'abac' } },
  { id: 'abac-baglam', show: 'karar', p: { ...DEFAULTS, model: 'abac', place: 'ev' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'kural', show: 'kural', p },
  { id: 'karar', show: 'karar', p },
];

export const STEP_MS = 4000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
// Kararlar kişi kişi gelir: k. kişinin kararı bu anda görünür.
export const decisionAt = (k: number) => 0.2 + k * 0.25;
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

export interface ErisimLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Model düğmeleri: sol, üst, genişlik, yükseklik ve aralık.
  readonly chips: readonly [number, number, number, number, number];
  // Kutular: x0, x1, y0, y1. Kişiler kutusu üç satıra bölünür.
  readonly file: readonly [number, number, number, number];
  readonly rule: readonly [number, number, number, number];
  readonly users: readonly [number, number, number, number];
  readonly gap: number;
  readonly pad: number;
  // Kural kutusundaki satır aralığı.
  readonly ruleLine: number;
  readonly footY: number;
}
export const ERISIM_WIDE: ErisimLayout = {
  width: 600,
  height: 400,
  font: 13,
  chips: [14, 12, 84, 26, 8],
  file: [14, 234, 50, 136],
  rule: [14, 234, 146, 360],
  users: [246, 586, 50, 360],
  gap: 8,
  pad: 10,
  ruleLine: 21,
  footY: 384,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const ERISIM_NARROW: ErisimLayout = {
  width: 400,
  height: 286,
  font: 11,
  chips: [8, 6, 60, 20, 6],
  file: [8, 168, 32, 92],
  rule: [8, 168, 100, 262],
  users: [176, 392, 32, 262],
  gap: 6,
  pad: 7,
  ruleLine: 15,
  footY: 278,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// k. kişinin satırı.
export const userRow = (v: ErisimLayout, k: number) => {
  const [x0, x1, y0, y1] = v.users;
  const h = (y1 - y0 - 2 * v.gap) / 3;
  return { x: x0, y: y0 + k * (h + v.gap), w: x1 - x0, h };
};
// Kişi satırının içi: ad, rol ve departman, seviye ve iki karar etiketi. Geniş yerleşimde etiketler sağda alt alta,
// dar yerleşimde yazıya yer kalsın diye satırın altında yan yana durur.
export const userLines = (v: ErisimLayout, h: number) => {
  const narrow = v.width < 500;
  const top = narrow ? 17 : 26;
  const step = narrow ? 14 : 20;
  const badgeH = v.font + 6;
  if (narrow) return { name: top, line2: top + step, line3: top + 2 * step, badgeH, side: false, badge1: h - badgeH - 5, badge2: h - badgeH - 5 };
  const bgap = (h - 2 * badgeH) / 3;
  return { name: top, line2: top + step, line3: top + 2 * step, badgeH, side: true, badge1: bgap, badge2: 2 * bgap + badgeH };
};

// Deneyin adım metinleri; anahtarlar src/i18n/erisim-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function ruleText(p: Params): TextPart[] {
  if (p.model === 'dac') return [part('kural-dac'), ...(p.share ? [part('paylasim')] : [])];
  if (p.model === 'mac') return [part('kural-mac', { l: `@lv-${p.label}` })];
  if (p.model === 'rbac') return [part('kural-rbac'), ...(p.promote ? [part('terfi')] : [])];
  return [part('kural-abac', { t: `@t-${p.time}`, y: `@y-${p.place}` }), ...(p.promote ? [part('terfi')] : [])];
}
function stageText(stage: Stage): LabText {
  const p = stage.p;
  if (stage.show === 'kural') return { title: part(`m-${p.model}`), body: ruleText(p) };
  return {
    title: part('b-karar'),
    body: [
      ...USERS.map((u) => {
        const d = decide(p, u);
        return part('kisi', { u: `@${u}`, ro: d.read ? '@okur' : '@okuyamaz', wo: d.write ? '@yazar' : '@yazamaz', why: `@w-${d.why}` });
      }),
      part(`son-${p.model}`),
    ],
  };
}

export interface ErisimLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ErisimLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
