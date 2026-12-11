import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Kapsam, izin ve kurallar. Sızma testi, sistemin sahibinin imzaladığı bir kapsam belgesiyle başlar. Belge hangi
// hedeflere, hangi eylemlerle ve hangi saatlerde dokunulabileceğini yazar. Test eden kişi her eylemden önce isteğini
// belgeye karşı dört soruyla denetler: izin imzalı mı, hedef kapsamda mı, eylem izinli mi, saat uygun mu. İlk hayır
// cevabında durulur. İzinsiz bir sisteme girmek suçtur; Türkiye'de TCK 243, Amerika'da CFAA.
//
// Ödeme sayfası müşterinin değil, bir ödeme kuruluşunun sunucusunda çalışır. Müşteri sahibi olmadığı bir sistem için
// izin veremez; bu yüzden belge onu kapsam dışı yazar.

export const TARGETS = ['web', 'vpn', 'odeme'] as const;
export type Target = (typeof TARGETS)[number];
export const ACTIONS = ['tarama', 'parola', 'dos'] as const;
export type Action = (typeof ACTIONS)[number];
export const TIMES = ['mesai', 'gece'] as const;
export type Time = (typeof TIMES)[number];
// Belgedeki adresler belgeleme için ayrılmış bloklardan, RFC 5737.
export const ADDRESS: Readonly<Record<Target, string>> = { web: '203.0.113.10', vpn: '203.0.113.12', odeme: '198.51.100.20' };
export const IN_SCOPE: readonly Target[] = ['web', 'vpn'];
export const ALLOWED: readonly Action[] = ['tarama', 'parola'];
// Test saatleri: hafta içi 09.00 ile 18.00.
export const WINDOW: Readonly<Record<Time, boolean>> = { mesai: true, gece: false };

// Dört denetim, sırayla. Her biri belgenin bir bölümüne bakar.
export const CHECKS = ['izin', 'hedef', 'eylem', 'saat'] as const;
export type Check = (typeof CHECKS)[number];
export const SECTIONS = ['imza', 'kapsamda', 'disi', 'izinli', 'yasak', 'saatler'] as const;
export type Section = (typeof SECTIONS)[number];

export interface Params {
  readonly target: Target;
  readonly action: Action;
  readonly time: Time;
}
export const ALL_PARAMS: readonly Params[] = TARGETS.flatMap((target) => ACTIONS.flatMap((action) => TIMES.map((time) => ({ target, action, time }))));

export type Verdict = 'izinli' | 'kapsam-disi' | 'yasak' | 'saat-disi';
export interface Outcome {
  readonly verdict: Verdict;
  // Kalınan denetim; hepsi geçerse yoktur.
  readonly failAt: number | null;
  // Her denetimin cevabı; kalınandan sonrakilere bakılmaz.
  readonly answers: readonly (boolean | null)[];
}
export function outcome(p: Params): Outcome {
  const results: Record<Check, boolean> = {
    izin: true,
    hedef: IN_SCOPE.includes(p.target),
    eylem: ALLOWED.includes(p.action),
    saat: WINDOW[p.time],
  };
  const failAt = CHECKS.findIndex((c) => !results[c]);
  const answers = CHECKS.map((c, k) => (failAt >= 0 && k > failAt ? null : results[c]));
  const verdict: Verdict = failAt < 0 ? 'izinli' : (['izinli', 'kapsam-disi', 'yasak', 'saat-disi'] as const)[failAt]!;
  return { verdict, failAt: failAt < 0 ? null : failAt, answers };
}
// Denetimin baktığı belge bölümü. Hedef kapsamda değilse kapsam dışı bölümünde bulunur; eylem yasaksa yasak bölümünde.
export function sectionOf(check: Check, p: Params): Section {
  if (check === 'izin') return 'imza';
  if (check === 'hedef') return IN_SCOPE.includes(p.target) ? 'kapsamda' : 'disi';
  if (check === 'eylem') return ALLOWED.includes(p.action) ? 'izinli' : 'yasak';
  return 'saatler';
}

export type Show = 'bos' | 'denetim';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const NORMAL: Params = { target: 'web', action: 'tarama', time: 'mesai' };
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: NORMAL },
  { id: 'izinli', show: 'denetim', p: NORMAL },
  { id: 'kapsam-disi', show: 'denetim', p: { target: 'odeme', action: 'tarama', time: 'mesai' } },
  { id: 'yasak', show: 'denetim', p: { target: 'web', action: 'dos', time: 'mesai' } },
  { id: 'saat-disi', show: 'denetim', p: { target: 'vpn', action: 'parola', time: 'gece' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'denetim', show: 'denetim', p },
];

export const STEP_MS = 5000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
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

// Denetimin durumu: sırası gelmedi, bakılıyor, geçti, kaldı ya da kalınan denetimden sonra olduğu için atlandı.
export type CheckState = 'bekliyor' | 'bakiliyor' | 'gecti' | 'kaldi' | 'atlandi';
// Denetim k, ilerleyiş k'yı geçince bakılır ve k + 0,6'da cevabı yazılır. Karar son denetimden sonra gelir.
export const ANSWER_AT = 0.6;
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'denetim';
  const o = outcome(stage.p);
  // Kaç denetime bakılacağı: kalınana kadar, kalınan dahil.
  const n = o.failAt === null ? CHECKS.length : o.failAt + 1;
  const pos = on ? (n + 0.6) * q : 0;
  const states = CHECKS.map((_, k): CheckState => {
    if (!on) return 'bekliyor';
    if (k >= n) return pos >= n ? 'atlandi' : 'bekliyor';
    if (pos <= k) return 'bekliyor';
    if (pos < k + ANSWER_AT) return 'bakiliyor';
    return o.answers[k] ? 'gecti' : 'kaldi';
  });
  const looking = states.findIndex((s) => s === 'bakiliyor');
  return {
    pos,
    states,
    // Belgede o an vurgulanan bölüm.
    section: looking >= 0 ? sectionOf(CHECKS[looking]!, stage.p) : null,
    verdict: on && pos >= n + 0.1 ? o.verdict : null,
  };
}

export type Box = readonly [number, number, number, number];
export interface KapsamLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda kapsam belgesi; sağda istek, denetimler ve karar.
  readonly doc: Box;
  readonly request: Box;
  readonly checks: Box;
  readonly result: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const KAPSAM_WIDE: KapsamLayout = {
  width: 600,
  height: 400,
  font: 13,
  doc: [14, 290, 14, 362],
  request: [302, 586, 14, 116],
  checks: [302, 586, 128, 256],
  result: [302, 586, 268, 362],
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const KAPSAM_NARROW: KapsamLayout = {
  width: 400,
  height: 290,
  font: 11,
  doc: [8, 186, 8, 270],
  request: [194, 392, 8, 82],
  checks: [194, 392, 90, 190],
  result: [194, 392, 198, 270],
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: KapsamLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Belgenin satırları: başlık, sonra her bölümün başlığı ve değerleri. Kapsamda bölümünde iki hedef vardır.
export const DOC_ROWS: readonly { readonly section: Section | null; readonly kind: 'baslik' | 'bolum' | 'deger'; readonly key: string }[] = [
  { section: null, kind: 'baslik', key: 'title' },
  { section: 'imza', kind: 'bolum', key: 'imza' },
  { section: 'imza', kind: 'deger', key: 'imza' },
  { section: 'kapsamda', kind: 'bolum', key: 'kapsamda' },
  { section: 'kapsamda', kind: 'deger', key: 'web' },
  { section: 'kapsamda', kind: 'deger', key: 'vpn' },
  { section: 'disi', kind: 'bolum', key: 'disi' },
  { section: 'disi', kind: 'deger', key: 'odeme' },
  { section: 'izinli', kind: 'bolum', key: 'izinli' },
  { section: 'izinli', kind: 'deger', key: 'izinli' },
  { section: 'yasak', kind: 'bolum', key: 'yasak' },
  { section: 'yasak', kind: 'deger', key: 'yasak' },
  { section: 'saatler', kind: 'bolum', key: 'saatler' },
  { section: 'saatler', kind: 'deger', key: 'saatler' },
];

// Deneyin adım metni; anahtarlar src/i18n/kapsam-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  const vars = { t: `@t-${p.target}`, a: `@a-${p.action}`, h: `@h-${p.time}`, ip: ADDRESS[p.target] };
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part('hazir', vars)] };
  return { title: part('b-denetim'), body: [part('istek', vars), part(`r-${o.verdict}`, vars)] };
}

export interface KapsamLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): KapsamLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
