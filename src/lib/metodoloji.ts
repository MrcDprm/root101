import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Metodolojiler, PTES ve OWASP. PTES bir sızma testini yedi aşamaya böler; OWASP WSTG ise bir web uygulamasında
// denenecek testlerin listesidir, her testin bir kimliği vardır. Benzetimde aynı şirket iki web varlığıyla test edilir:
// dışarıya açık site ve çalışan portalı. Beş bulgu vardır, her biri bir WSTG testine karşılık gelir.
//
// Kişi bir aşamayı atlar ya da kontrol listesi olmadan çalışır. Atlanan aşamanın işi de atlanır:
// - Ön görüşme yoksa imzalı izin ve kapsam yoktur; test başlamaz.
// - Bilgi toplama yoksa sunucu sürümü görülmez ve portalın adresi bulunmaz; portaldaki üç zafiyet test edilmez.
// - Tehdit modelleme yoksa kimin hangi kaydı görebileceği bilinmez; IDOR denenmez.
// - Kontrol listesi yoksa sıkıcı ama gerekli testler unutulur: hesap kilitleme ve çerez bayrakları.
// - Sömürü sonrası yoksa SQL injection ile nereye kadar gidilebildiği gösterilmez; bulgu Kritik yerine Yüksek yazılır.
// - Raporlama yoksa bulunan her şey test edende kalır; müşteriye hiçbir şey ulaşmaz.

export const PHASES = ['on-gorusme', 'bilgi', 'tehdit', 'analiz', 'somuru', 'sonrasi', 'rapor'] as const;
export type Phase = (typeof PHASES)[number];
export const SKIPS = ['yok', 'on-gorusme', 'bilgi', 'tehdit', 'sonrasi', 'rapor'] as const;
export type Skip = (typeof SKIPS)[number];
export const CHECKLISTS = ['wstg', 'serbest'] as const;
export type Checklist = (typeof CHECKLISTS)[number];
export const FINDINGS = ['sunucu', 'kilit', 'cerez', 'idor', 'sql'] as const;
export type Finding = (typeof FINDINGS)[number];
export const WSTG: Readonly<Record<Finding, string>> = { sunucu: 'INFO-02', kilit: 'ATHN-03', cerez: 'SESS-02', idor: 'ATHZ-04', sql: 'INPV-05' };
export const ON_PORTAL: Readonly<Record<Finding, boolean>> = { sunucu: false, kilit: true, cerez: false, idor: true, sql: true };
// Bulgunun bulunduğu aşama: sunucu sürümü bilgi toplamada, diğerleri zafiyet analizinde.
export const FOUND_IN: Readonly<Record<Finding, Phase>> = { sunucu: 'bilgi', kilit: 'analiz', cerez: 'analiz', idor: 'analiz', sql: 'analiz' };
// Kontrol listesi olmadan unutulan testler.
export const ROUTINE: readonly Finding[] = ['kilit', 'cerez'];
export const SEVERITIES = ['dusuk', 'orta', 'yuksek', 'kritik'] as const;
export type Severity = (typeof SEVERITIES)[number];
export const BASE_SEVERITY: Readonly<Record<Finding, Severity>> = { sunucu: 'dusuk', kilit: 'orta', cerez: 'dusuk', idor: 'yuksek', sql: 'yuksek' };

export interface Params {
  readonly skip: Skip;
  readonly checklist: Checklist;
}
export const ALL_PARAMS: readonly Params[] = SKIPS.flatMap((skip) => CHECKLISTS.map((checklist) => ({ skip, checklist })));

// Kaçan bulgunun nedeni: bilgi toplanmadı, portal bilinmiyordu, kontrol listesi yoktu, rol modeli yoktu.
export type Reason = 'bilgi' | 'portal' | 'liste' | 'tehdit';
export type Final = 'raporda' | 'raporsuz' | 'kacti' | 'yapilmadi';
export interface Outcome {
  readonly started: boolean;
  readonly found: Readonly<Record<Finding, boolean>>;
  readonly reason: Readonly<Record<Finding, Reason | null>>;
  readonly severity: Readonly<Record<Finding, Severity>>;
  readonly final: Readonly<Record<Finding, Final>>;
  readonly reported: number;
  // Rapordaki en ağır bulgu; rapor boşsa yoktur.
  readonly worst: Severity | null;
}
const byFinding = <T>(f: (x: Finding) => T) => Object.fromEntries(FINDINGS.map((x) => [x, f(x)])) as Record<Finding, T>;
function missReason(x: Finding, p: Params): Reason | null {
  if (x === 'sunucu' && p.skip === 'bilgi') return 'bilgi';
  if (ON_PORTAL[x] && p.skip === 'bilgi') return 'portal';
  if (ROUTINE.includes(x) && p.checklist === 'serbest') return 'liste';
  if (x === 'idor' && p.skip === 'tehdit') return 'tehdit';
  return null;
}
export function outcome(p: Params): Outcome {
  const started = p.skip !== 'on-gorusme';
  const reason = byFinding((x) => (started ? missReason(x, p) : null));
  const found = byFinding((x) => started && reason[x] === null);
  const severity = byFinding((x): Severity => (x === 'sql' && p.skip !== 'sonrasi' ? 'kritik' : BASE_SEVERITY[x]));
  const final = byFinding((x): Final => (!started ? 'yapilmadi' : !found[x] ? 'kacti' : p.skip === 'rapor' ? 'raporsuz' : 'raporda'));
  const inReport = FINDINGS.filter((x) => final[x] === 'raporda');
  const worst = inReport.length ? SEVERITIES[Math.max(...inReport.map((x) => SEVERITIES.indexOf(severity[x])))]! : null;
  return { started, found, reason, severity, final, reported: inReport.length, worst };
}

export type Show = 'bos' | 'test';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const FULL: Params = { skip: 'yok', checklist: 'wstg' };
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: FULL },
  { id: 'tam', show: 'test', p: FULL },
  { id: 'serbest', show: 'test', p: { skip: 'yok', checklist: 'serbest' } },
  { id: 'bilgi', show: 'test', p: { skip: 'bilgi', checklist: 'wstg' } },
  { id: 'sonrasi', show: 'test', p: { skip: 'sonrasi', checklist: 'wstg' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'test', show: 'test', p },
];

export const STEP_MS = 7000;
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

// Aşamanın durumu: sırası gelmedi, sürüyor, bitti ya da atlandı. İzin yoksa ilk aşamadan sonra test durur.
export type PhaseState = 'bekliyor' | 'suruyor' | 'bitti' | 'atlandi' | 'durdu';
// Bulgunun o anki durumu. Bulunan bulgu sömürüde kanıtlanır, raporlamada rapora girer.
export type Status = 'bulundu' | 'kanitlandi' | Final;
// Aşama k, ilerleyiş k'yı geçince başlar; bulgu bulunduğu aşamanın ortasında belirir.
const at = (phase: Phase) => PHASES.indexOf(phase) + 0.5;
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'test';
  const p = stage.p;
  const o = outcome(p);
  const pos = on ? PHASES.length * q : 0;
  const done = on && q >= 1;
  const phases = PHASES.map((ph, k): PhaseState => {
    if (!on || pos <= k) return 'bekliyor';
    if (!o.started && k > 0) return 'durdu';
    if (ph === p.skip) return 'atlandi';
    return pos < k + 1 ? 'suruyor' : 'bitti';
  });
  const status = byFinding((x): Status | null => {
    if (!on) return null;
    if (!o.started) return done ? 'yapilmadi' : null;
    if (pos < at(FOUND_IN[x])) return null;
    if (!o.found[x]) return 'kacti';
    if (pos >= at('rapor')) return o.final[x];
    return pos >= at('somuru') ? 'kanitlandi' : 'bulundu';
  });
  // SQL injection'ın ağırlığı sömürü sonrasında yükselir; ondan önce temel ağırlığı görünür.
  const severity = byFinding((x): Severity | null => (status[x] && o.found[x] ? (pos >= at('sonrasi') ? o.severity[x] : BASE_SEVERITY[x]) : null));
  return { pos, phases, status, severity, report: done && o.started };
}

export type Box = readonly [number, number, number, number];
export interface MetodolojiLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Solda PTES aşamaları, sağda WSTG testleri ve bulgular, altta rapor.
  readonly phases: Box;
  readonly tests: Box;
  readonly report: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const METODOLOJI_WIDE: MetodolojiLayout = {
  width: 600,
  height: 400,
  font: 13,
  phases: [14, 240, 14, 290],
  tests: [252, 586, 14, 290],
  report: [14, 586, 302, 362],
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const METODOLOJI_NARROW: MetodolojiLayout = {
  width: 400,
  height: 290,
  font: 11,
  phases: [8, 180, 8, 214],
  tests: [188, 392, 8, 214],
  report: [8, 392, 222, 268],
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: MetodolojiLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Aşama satırları başlığın altında eşit aralıkla dizilir; WSTG kutusunda her bulgu iki satırdır.
export const phaseY = (v: MetodolojiLayout, k: number) => {
  const top = rowY(v, v.phases, 0) + 6;
  const step = (v.phases[3] - v.pad - top) / PHASES.length;
  return top + step * (k + 0.5) + v.font * 0.35;
};
export const testY = (v: MetodolojiLayout, k: number) => {
  const top = rowY(v, v.tests, 0) + 2;
  const step = (v.tests[3] - v.pad - top) / FINDINGS.length;
  return top + step * k + v.font;
};

// Deneyin adım metni; anahtarlar src/i18n/metodoloji-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const o = outcome(p);
  const vars = { s: `@s-${p.skip}`, c: `@c-${p.checklist}` };
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.skip === 'yok' ? 'tam' : 'atla'}`, vars), part(`liste-${p.checklist}`)] };
  if (!o.started) return { title: part('b-izin'), body: [part('r-izin')] };
  const found = FINDINGS.filter((x) => o.found[x]).length;
  const body: TextPart[] = [];
  if (p.skip === 'rapor') body.push(part('r-rapor-yok', { n: found }));
  else if (o.reported === 0) body.push(part('r-bos'));
  else body.push(part('r-ozet', { n: o.reported, w: `@v-${o.worst}` }));
  if (p.skip === 'bilgi') body.push(part('e-bilgi'));
  const routine = ROUTINE.filter((x) => o.reason[x] === 'liste');
  if (routine.length) body.push(part('e-liste', { x: routine.map((x) => `@f-${x}`).join('|') }));
  if (p.skip === 'tehdit') body.push(part('e-tehdit'));
  if (p.skip === 'sonrasi') body.push(part('e-sonrasi'));
  if (p.skip === 'yok' && p.checklist === 'wstg') body.push(part('e-tam'));
  return { title: part('b-test'), body };
}

export interface MetodolojiLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): MetodolojiLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
