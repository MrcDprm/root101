import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Zafiyet tarama. Tarayıcı hedef 203.0.113.10'da dört kontrol çalıştırır ve bulguları gerçekle karşılaştırır.
// - Kimliksiz tarama yalnız ağdan görüneni bilir: servisin söylediği sürüm, açık ayarlar. Dağıtımlar güvenlik
//   yamasını ana sürüm numarasını değiştirmeden pakete ekler, değişen yalnız paketin sürüm ekidir; yamalı sunucu da
//   eski sürümü söyler ve yanlış alarm çıkar.
// - Kimlikli tarama sunucuya oturum açar, kurulu paketlerin sürüm ekini okur ve yerel zafiyetleri de görür; servisi
//   çökerten hatayı da paket sürümünden, tetiklemeden bulur.
// - Güvenli kontroller kapalıysa tarayıcı zafiyeti gerçekten tetikleyen kontrolleri de çalıştırır; eski servis çöker.

export const MODES = ['kimliksiz', 'kimlikli'] as const;
export type Mode = (typeof MODES)[number];
export const TARGETS = ['eski', 'yamali'] as const;
export type Target = (typeof TARGETS)[number];
export const SAFETY = ['acik', 'kapali'] as const;
export type Safety = (typeof SAFETY)[number];

export const TARGET_IP = '203.0.113.10';

export interface Check {
  readonly id: string;
  // Zafiyet hangi hedef durumunda gerçekten var.
  readonly realIn: readonly Target[];
  // Kimliksiz tarama bu kontrolde ne görür: sürüme bakar, ayarı görür ya da hiç göremez.
  readonly remote: 'surum' | 'ayar' | 'yok';
  // Kontrol yalnız güvenli kontroller kapalıyken çalışır ve zafiyet varsa servisi çökertir.
  readonly dangerous: boolean;
}
export const CHECKS: readonly Check[] = [
  // Web sunucusu sürümündeki bilinen zafiyet: yamalı sunucu da eski sürüm numarasını söyler.
  { id: 'web-surum', realIn: ['eski'], remote: 'surum', dangerous: false },
  // TLS 1.0 hala açık: bir ayar sorunudur, paket güncellemesi kapatmaz.
  { id: 'tls10', realIn: ['eski', 'yamali'], remote: 'ayar', dangerous: false },
  // Yerel yetki yükseltme zafiyeti olan paket: ağdan görünmez.
  { id: 'yerel-paket', realIn: ['eski'], remote: 'yok', dangerous: false },
  // Servisi çökerten zafiyet: dışarıdan ancak tetiklenerek doğrulanır, kimlikli tarama paket sürümünden bulur.
  { id: 'cokme', realIn: ['eski'], remote: 'yok', dangerous: true },
];

export interface Params {
  readonly mode: Mode;
  readonly target: Target;
  readonly safety: Safety;
}
export const ALL_PARAMS: readonly Params[] = MODES.flatMap((mode) => TARGETS.flatMap((target) => SAFETY.map((safety) => ({ mode, target, safety }))));

// Kontrolün sonucu: doğru bulgu, yanlış alarm, kaçan zafiyet, temiz ya da çalıştırılmadı.
export type Verdict = 'dogru' | 'yanlis-alarm' | 'kacan' | 'temiz' | 'atlandi';
export interface Result {
  readonly check: Check;
  readonly real: boolean;
  readonly flagged: boolean;
  // Kontrol bir sonuç verdi mi; tehlikeli kontrol kimliksiz taramada güvenli kontroller açıkken çalışmaz.
  readonly ran: boolean;
  // Tehlikeli kontrol zafiyeti gerçekten tetikledi mi.
  readonly triggered: boolean;
  readonly verdict: Verdict;
}
export function judge(p: Params, c: Check): Result {
  const real = c.realIn.includes(p.target);
  let flagged: boolean;
  let ran = true;
  let triggered = false;
  if (c.dangerous) {
    triggered = p.safety === 'kapali';
    // Kimlikli tarama hatayı paket sürümünden bulur; tetikleyen kontrol yalnız güvenli kontroller kapalıyken çalışır.
    ran = triggered || p.mode === 'kimlikli';
    flagged = ran && real;
  } else if (p.mode === 'kimlikli') flagged = real;
  else if (c.remote === 'surum') flagged = true;
  else if (c.remote === 'ayar') flagged = real;
  else flagged = false;
  const verdict: Verdict = !ran ? (real ? 'kacan' : 'atlandi') : flagged ? (real ? 'dogru' : 'yanlis-alarm') : real ? 'kacan' : 'temiz';
  return { check: c, real, flagged, ran, triggered, verdict };
}
export interface Outcome {
  readonly results: readonly Result[];
  readonly truePos: number;
  readonly falsePos: number;
  readonly missed: number;
  // Tehlikeli kontrol servisi çökertti mi.
  readonly crashed: boolean;
}
export function outcome(p: Params): Outcome {
  const results = CHECKS.map((c) => judge(p, c));
  const n = (v: Verdict) => results.filter((r) => r.verdict === v).length;
  return {
    results,
    truePos: n('dogru'),
    falsePos: n('yanlis-alarm'),
    missed: n('kacan'),
    crashed: results.some((r) => r.triggered && r.real),
  };
}

export type Show = 'bos' | 'tarama';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { mode: 'kimliksiz', target: 'eski', safety: 'acik' } },
  { id: 'kimliksiz', show: 'tarama', p: { mode: 'kimliksiz', target: 'eski', safety: 'acik' } },
  { id: 'yanlis-alarm', show: 'tarama', p: { mode: 'kimliksiz', target: 'yamali', safety: 'acik' } },
  { id: 'kimlikli', show: 'tarama', p: { mode: 'kimlikli', target: 'yamali', safety: 'acik' } },
  { id: 'guvenli-kapali', show: 'tarama', p: { mode: 'kimliksiz', target: 'eski', safety: 'kapali' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'tarama', show: 'tarama', p },
];

export const STEP_MS = 6000;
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

// Kontroller ilerleyişin ilk %70'inde sırayla çalışır: aralığın ilk yarısında tarayıcı bulgusunu yazar. Gerçekle
// karşılaştırma ve sonuç tarama bitince gelir.
export const CHECK_END = 0.7;
export type CheckView = 'bekliyor' | 'bulgu' | 'karar';
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'tarama';
  const slot = CHECK_END / CHECKS.length;
  const checks = Object.fromEntries(CHECKS.map((c, k) => [c.id, !on || q < (k + 0.5) * slot ? 'bekliyor' : q < 0.85 ? 'bulgu' : 'karar'])) as Record<string, CheckView>;
  // Tehlikeli kontrol çalışınca servis o anda çöker.
  const crashAt = (CHECKS.findIndex((c) => c.dangerous) + 0.5) * slot;
  const crashed = on && outcome(stage.p).crashed && q >= crashAt;
  return { checks, crashed, done: on && q >= 1 };
}

export type Box = readonly [number, number, number, number];
export interface ZafiyetTaramaLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda sunucu, sağda tarayıcının raporu, altta sonuç.
  readonly server: Box;
  readonly report: Box;
  readonly result: Box;
  readonly rowH: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const ZAFIYETTARAMA_WIDE: ZafiyetTaramaLayout = {
  width: 600,
  height: 400,
  font: 13,
  server: [14, 196, 14, 250],
  report: [206, 586, 14, 250],
  result: [14, 586, 260, 362],
  rowH: 40,
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const ZAFIYETTARAMA_NARROW: ZafiyetTaramaLayout = {
  width: 400,
  height: 290,
  font: 11,
  server: [8, 146, 8, 186],
  report: [152, 392, 8, 186],
  result: [8, 392, 194, 270],
  rowH: 32,
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: ZafiyetTaramaLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Rapordaki kontrol satırı; başlığın altından başlar.
export function checkRow(v: ZafiyetTaramaLayout, k: number): Box {
  const b = v.report;
  const gap = v.pad / 2;
  const y = rowY(v, b, 0) + v.pad + k * (v.rowH + gap);
  return [b[0] + v.pad, b[1] - v.pad, y, y + v.rowH];
}

// Deneyin adım metni; anahtarlar src/i18n/zafiyettarama-deney.ts'tedir. Kontrol adları @ ile names'ten gelir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const ids = (rs: readonly Result[]) => rs.map((r) => `@${r.check.id}`).join('|');
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.mode}`), part(`ayar-${p.target}`), part(`guvenli-${p.safety}`)] };
  const of = (v: Verdict) => o.results.filter((r) => r.verdict === v);
  const body: TextPart[] = [];
  // TLS 1.0 ayarı her durumda gerçek ve görünür; en az bir doğru bulgu hep vardır.
  body.push(part('dogru', { n: o.truePos, x: ids(of('dogru')) }));
  if (o.falsePos) body.push(part('yanlis-alarm', { x: ids(of('yanlis-alarm')) }));
  const missed = of('kacan');
  const missedLocal = missed.filter((r) => !r.check.dangerous);
  if (missedLocal.length) body.push(part('kacan', { x: ids(missedLocal) }));
  if (missed.some((r) => r.check.dangerous)) body.push(part('kacan-guvenli'));
  if (o.results.some((r) => r.check.dangerous && r.real && p.mode === 'kimlikli')) body.push(part('cokme-surum'));
  if (o.crashed) body.push(part('cokme'));
  return { title: part(`b-${p.mode}`), body };
}

export interface ZafiyetTaramaLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ZafiyetTaramaLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
