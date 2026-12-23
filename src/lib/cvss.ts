import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// CVE ve CVSS. CVE bir zafiyete herkesin aynı adla andığı bir kimlik verir. CVSS 3.1 temel puanı sekiz ölçütten
// hesaplanır: dördü sömürülebilirliği, kapsam ve üç etki ölçütü zararı anlatır. Formül ve ağırlıklar FIRST'ün
// CVSS 3.1 belirtimindeki gibidir; puan 0 ile 10 arasındadır ve önem derecesine çevrilir.

export const AV = ['N', 'A', 'L', 'P'] as const;
export const AC = ['L', 'H'] as const;
export const PR = ['N', 'L', 'H'] as const;
export const UI = ['N', 'R'] as const;
export const SC = ['U', 'C'] as const;
export const CIA = ['H', 'L', 'N'] as const;
export interface Vector {
  readonly av: (typeof AV)[number];
  readonly ac: (typeof AC)[number];
  readonly pr: (typeof PR)[number];
  readonly ui: (typeof UI)[number];
  readonly s: (typeof SC)[number];
  readonly c: (typeof CIA)[number];
  readonly i: (typeof CIA)[number];
  readonly a: (typeof CIA)[number];
}
export type Metric = keyof Vector;
export const EXPLOIT_METRICS = ['av', 'ac', 'pr', 'ui'] as const;
export const IMPACT_METRICS = ['s', 'c', 'i', 'a'] as const;
export const METRIC_VALUES: Readonly<Record<Metric, readonly string[]>> = { av: AV, ac: AC, pr: PR, ui: UI, s: SC, c: CIA, i: CIA, a: CIA };

const W_AV = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 } as const;
const W_AC = { L: 0.77, H: 0.44 } as const;
const W_UI = { N: 0.85, R: 0.62 } as const;
export const W_CIA = { H: 0.56, L: 0.22, N: 0 } as const;
// Gereken yetkinin ağırlığı kapsam değişince artar: saldırgan zaten kendi bileşeninin ötesine geçer.
const prWeight = (v: Vector) => (v.pr === 'N' ? 0.85 : v.pr === 'L' ? (v.s === 'C' ? 0.68 : 0.62) : v.s === 'C' ? 0.5 : 0.27);

// CVSS 3.1'in yukarı yuvarlaması: kayan nokta hatası 4.0000001'i 4.1 yapmasın diye tamsayıyla yapılır.
export function roundup(x: number): number {
  const n = Math.round(x * 100000);
  return n % 10000 === 0 ? n / 100000 : (Math.floor(n / 10000) + 1) / 10;
}
export type Severity = 'yok' | 'dusuk' | 'orta' | 'yuksek' | 'kritik';
export const SEVERITIES: readonly Severity[] = ['yok', 'dusuk', 'orta', 'yuksek', 'kritik'];
// Önem derecelerinin alt sınırları.
export const SEVERITY_FROM: Readonly<Record<Severity, number>> = { yok: 0, dusuk: 0.1, orta: 4, yuksek: 7, kritik: 9 };
export const severityOf = (score: number): Severity => (score === 0 ? 'yok' : score < 4 ? 'dusuk' : score < 7 ? 'orta' : score < 9 ? 'yuksek' : 'kritik');

export interface Score {
  readonly iss: number;
  readonly impact: number;
  readonly exploitability: number;
  // Toplam, tavan ve yuvarlamadan önce; kapsam değişince 1,08 ile çarpılmış hali.
  readonly raw: number;
  readonly base: number;
  readonly severity: Severity;
  readonly capped: boolean;
}
export function score(v: Vector): Score {
  const iss = 1 - (1 - W_CIA[v.c]) * (1 - W_CIA[v.i]) * (1 - W_CIA[v.a]);
  const impact = v.s === 'U' ? 6.42 * iss : 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15;
  const exploitability = 8.22 * W_AV[v.av] * W_AC[v.ac] * prWeight(v) * W_UI[v.ui];
  const raw = impact <= 0 ? 0 : (v.s === 'U' ? 1 : 1.08) * (impact + exploitability);
  const base = impact <= 0 ? 0 : roundup(Math.min(raw, 10));
  return { iss, impact, exploitability, raw, base, severity: severityOf(base), capped: raw > 10 };
}
// Alt puanlar kayıtlarda bir ondalıkla gösterilir.
export const oneDecimal = (x: number) => (Math.round(Math.max(0, x) * 10) / 10).toFixed(1);
export const vectorString = (v: Vector) => `CVSS:3.1/AV:${v.av}/AC:${v.ac}/PR:${v.pr}/UI:${v.ui}/S:${v.s}/C:${v.c}/I:${v.i}/A:${v.a}`;
export const sameVector = (a: Vector, b: Vector) => vectorString(a) === vectorString(b);

// Örnek zafiyetler. Log4Shell gerçek bir kayıttır; NVD'deki CVSS 3.1 vektörü budur. Diğerleri yaygın zafiyet
// türlerinin tipik vektörleridir.
export interface Example {
  readonly id: string;
  readonly cve?: string;
  readonly v: Vector;
}
const full = { c: 'H', i: 'H', a: 'H' } as const;
export const EXAMPLES: readonly Example[] = [
  { id: 'uzaktan-kod', v: { av: 'N', ac: 'L', pr: 'N', ui: 'N', s: 'U', ...full } },
  { id: 'girisli-kod', v: { av: 'N', ac: 'L', pr: 'L', ui: 'N', s: 'U', ...full } },
  { id: 'dosya-ac', v: { av: 'L', ac: 'L', pr: 'N', ui: 'R', s: 'U', ...full } },
  { id: 'log4shell', cve: 'CVE-2021-44228', v: { av: 'N', ac: 'L', pr: 'N', ui: 'N', s: 'C', ...full } },
  { id: 'xss', v: { av: 'N', ac: 'L', pr: 'N', ui: 'R', s: 'C', c: 'L', i: 'L', a: 'N' } },
  { id: 'dos', v: { av: 'N', ac: 'L', pr: 'N', ui: 'N', s: 'U', c: 'N', i: 'N', a: 'H' } },
];
export const exampleOf = (v: Vector) => EXAMPLES.find((e) => sameVector(e.v, v));
const example = (id: string) => (EXAMPLES.find((e) => e.id === id) as Example).v;

export type Show = 'bos' | 'hesap';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly v: Vector;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', v: example('uzaktan-kod') },
  { id: 'uzaktan', show: 'hesap', v: example('uzaktan-kod') },
  { id: 'giris', show: 'hesap', v: example('girisli-kod') },
  { id: 'yerel', show: 'hesap', v: example('dosya-ac') },
  { id: 'kapsam', show: 'hesap', v: example('log4shell') },
];
export const experimentStages = (v: Vector): Stage[] => [
  { id: 'hazir', show: 'bos', v },
  { id: 'hesap', show: 'hesap', v },
];
// Deneyde değiştirilebilecek bütün vektörler; testler hepsini dener.
export const ALL_VECTORS: readonly Vector[] = AV.flatMap((av) =>
  AC.flatMap((ac) => PR.flatMap((pr) => UI.flatMap((ui) => SC.flatMap((s) => CIA.flatMap((c) => CIA.flatMap((i) => CIA.map((a) => ({ av, ac, pr, ui, s, c, i, a })))))))),
);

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

// Hesap üç aşamada görünür: önce sömürülebilirlik çubuğu dolar, sonra etki çubuğu, en son temel puan yazılır.
export const EXPLOIT_END = 0.3;
export const IMPACT_END = 0.6;
export const SCORE_AT = 0.7;
export function visible(stage: Stage, q: number) {
  const on = stage.show === 'hesap';
  return {
    exploit: on ? clamp01(q / EXPLOIT_END) : 0,
    impact: on ? clamp01((q - EXPLOIT_END) / (IMPACT_END - EXPLOIT_END)) : 0,
    score: on && q >= SCORE_AT,
    done: on && q >= 1,
  };
}

export type Box = readonly [number, number, number, number];
export interface CvssLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Üstte kayıt, ortada sömürülebilirlik ve etki, altta puan ve önem ölçeği.
  readonly record: Box;
  readonly exploit: Box;
  readonly impact: Box;
  readonly score: Box;
  // Puan kutusunda ölçeğin başladığı yer.
  readonly scaleX: number;
  readonly chipH: number;
  readonly barH: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const CVSS_WIDE: CvssLayout = {
  width: 600,
  height: 400,
  font: 13,
  record: [14, 586, 14, 96],
  exploit: [14, 296, 106, 250],
  impact: [304, 586, 106, 250],
  score: [14, 586, 260, 362],
  scaleX: 240,
  chipH: 24,
  barH: 10,
  lineH: 22,
  pad: 12,
  footY: 388,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const CVSS_NARROW: CvssLayout = {
  width: 400,
  height: 290,
  font: 11,
  record: [8, 392, 8, 70],
  exploit: [8, 198, 78, 186],
  impact: [202, 392, 78, 186],
  score: [8, 392, 194, 270],
  scaleX: 160,
  chipH: 18,
  barH: 8,
  lineH: 16,
  pad: 8,
  footY: 284,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: CvssLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Ölçüt kartı: kutuda iki sütun, iki satır; başlığın altından başlar.
export function chip(v: CvssLayout, box: Box, k: number): Box {
  const gap = v.pad / 2;
  const w = (box[1] - box[0] - 2 * v.pad - gap) / 2;
  const top = rowY(v, box, 0) + v.pad / 2;
  const x = box[0] + v.pad + (k % 2) * (w + gap);
  const y = top + Math.floor(k / 2) * (v.chipH + gap);
  return [x, x + w, y, y + v.chipH];
}
// Alt puan yazısı ve çubuğu, kartların altında.
export const barLabelY = (v: CvssLayout, box: Box) => chip(v, box, 3)[3] + v.pad / 2 + v.font - 1;
export function bar(v: CvssLayout, box: Box): Box {
  const y = barLabelY(v, box) + v.pad / 2;
  return [box[0] + v.pad, box[1] - v.pad, y, y + v.barH];
}
// Önem ölçeği: puan kutusunun sağında, 0'dan 10'a.
export function scale(v: CvssLayout): Box {
  const s = v.score;
  const mid = (s[2] + s[3]) / 2;
  return [s[0] + v.scaleX, s[1] - v.pad, mid - v.barH, mid + v.barH];
}

// Deneyin adım metni; anahtarlar src/i18n/cvss-deney.ts'tedir. Değer adları @ ile names'ten gelir, ondalık sayılar
// noktayla gelir ve Türkçede oynatıcı virgüle çevirir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const v = stage.v;
  const sc = score(v);
  if (stage.show === 'bos') {
    const ex = exampleOf(v);
    return { title: part('b-hazir'), body: [part('hazir'), ex ? part('ornek', { x: `@ornek-${ex.id}` }) : part('kendi')] };
  }
  const body: TextPart[] = [
    part('somurulebilirlik', { e: oneDecimal(sc.exploitability), av: `@av-${v.av}`, ac: `@ac-${v.ac}`, pr: `@pr-${v.pr}`, ui: `@ui-${v.ui}` }),
  ];
  if (sc.iss === 0) body.push(part('etki-sifir'));
  else {
    body.push(part('etki', { i: oneDecimal(sc.impact), c: `@cia-${v.c}`, ii: `@cia-${v.i}`, a: `@cia-${v.a}` }));
    body.push(part(v.s === 'C' ? 'kapsam-c' : 'kapsam-u'));
    // Kapsam değişince yalnız yetki gerektiren zafiyetlerde gereken yetkinin ağırlığı artar; yetki gerekmiyorsa 0,85 kalır.
    if (v.s === 'C' && v.pr !== 'N') body.push(part('kapsam-yetki', { pr: `@pr-${v.pr}` }));
    if (sc.capped) body.push(part('tavan'));
  }
  body.push(part('puan', { b: sc.base.toFixed(1), sev: `@sev-${sc.severity}` }));
  return { title: part('b-hesap'), body };
}

export interface CvssLab {
  readonly v: Vector;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(v: Vector, prefix = 'deney-'): CvssLab {
  const stages = experimentStages(v);
  return { v, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
