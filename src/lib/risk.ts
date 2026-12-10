import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Tehdit, zafiyet ve risk. Varlık korunmak istenen şeydir; burada bir şirketin müşteri veritabanı. Tehdit varlığa zarar
// verebilecek olaydır, zafiyet tehdidin içeri girdiği zayıflıktır; ikisi birleşince risk doğar. Risk olasılık çarpı
// etkidir, ikisi de 1 ile 5 arasında puanlanır ve 5 × 5 risk matrisine yerleşir. Önlem olasılığı ya da etkiyi düşürür,
// geriye kalan risk kalan risktir. Kalan risk kabul eşiğini aşmıyorsa kabul edilir, aşıyorsa daha çok azaltılır,
// aktarılır ya da riskli işten kaçınılır.

export const SCENARIOS = ['fidye', 'oltalama', 'sel'] as const;
export type Scenario = (typeof SCENARIOS)[number];
// Her senaryonun önlemi olasılığı ve etkiyi bu kadar düşürür; ikisi de 1'in altına inmez.
export const CONTROL: Record<Scenario, { readonly dl: number; readonly di: number }> = {
  fidye: { dl: 2, di: 2 },
  oltalama: { dl: 3, di: 0 },
  sel: { dl: 0, di: 3 },
};
export const SCORES = [1, 2, 3, 4, 5] as const;
export type Score = (typeof SCORES)[number];
export const THRESHOLDS = [4, 6, 9, 12] as const;
export type Threshold = (typeof THRESHOLDS)[number];

export type Band = 'dusuk' | 'orta' | 'yuksek' | 'kritik';
// Bantlar: 1-4 düşük, 5-9 orta, 10-16 yüksek, 20-25 kritik. 1-5 puanların çarpımı 17, 18 ve 19 olamaz.
export const bandOf = (r: number): Band => (r <= 4 ? 'dusuk' : r <= 9 ? 'orta' : r <= 16 ? 'yuksek' : 'kritik');

export interface Rating {
  readonly l: Score;
  readonly i: Score;
}
export interface Params {
  // Her senaryonun önlemsiz olasılığı ve etkisi.
  readonly ratings: Readonly<Record<Scenario, Rating>>;
  readonly controls: Readonly<Record<Scenario, boolean>>;
  readonly threshold: Threshold;
}
export const risk = (r: Rating) => r.l * r.i;
const atLeast1 = (x: number) => Math.max(1, x) as Score;
// Önlemden sonra kalan olasılık ve etki.
export const residual = (s: Scenario, p: Params): Rating => {
  const r = p.ratings[s];
  if (!p.controls[s]) return r;
  return { l: atLeast1(r.l - CONTROL[s].dl), i: atLeast1(r.i - CONTROL[s].di) };
};
export type Decision = 'kabul' | 'azalt';
export const decisionOf = (s: Scenario, p: Params): Decision => (risk(residual(s, p)) <= p.threshold ? 'kabul' : 'azalt');

export const DEFAULTS: Params = {
  ratings: { fidye: { l: 4, i: 5 }, oltalama: { l: 4, i: 4 }, sel: { l: 2, i: 5 } },
  controls: { fidye: true, oltalama: true, sel: true },
  threshold: 6,
};
const NO_CONTROLS: Params = { ...DEFAULTS, controls: { fidye: false, oltalama: false, sel: false } };

// Sahnede ne görünür: boş, tehditler, zafiyetler, ilk senaryonun puanı, üç senaryo, önlemler ve karar.
export type Show = 'bos' | 'tehdit' | 'zafiyet' | 'tek' | 'hepsi' | 'onlem' | 'karar';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: NO_CONTROLS },
  { id: 'tehdit', show: 'tehdit', p: NO_CONTROLS },
  { id: 'zafiyet', show: 'zafiyet', p: NO_CONTROLS },
  { id: 'risk', show: 'tek', p: NO_CONTROLS },
  { id: 'matris', show: 'hepsi', p: NO_CONTROLS },
  { id: 'onlem', show: 'onlem', p: DEFAULTS },
  { id: 'karar', show: 'karar', p: DEFAULTS },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'matris', show: 'hepsi', p },
  { id: 'onlem', show: 'onlem', p },
  { id: 'karar', show: 'karar', p },
];
// Sahne o aşamada senaryonun hangi satırlarını ve puanını gösterir.
export const shows = (show: Show) => ({
  threat: show !== 'bos',
  vuln: show !== 'bos' && show !== 'tehdit',
  scored: (s: Scenario) => show === 'hepsi' || show === 'onlem' || show === 'karar' || (show === 'tek' && s === 'fidye'),
  control: show === 'onlem' || show === 'karar',
  decision: show === 'karar',
});

export const STEP_MS = 3600;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.15;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  readonly fade: number;
  // Noktaların yeni yerine kayışı, 0 ile 1 arası.
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  if (step === 0) return { step, stage, prev: stage, fade: 1, q: 1 };
  return { step, stage, prev, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.6 - FADE)) };
}

export interface RiskLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly labelX: number;
  readonly headY: number;
  // Senaryo kartları: x aralığı, ilk kartın üstü, kart yüksekliği ve aralık.
  readonly cards: readonly [number, number, number, number, number];
  // Matris: sol, üst ve hücre boyu; eksen yazıları matrisin solunda ve altındadır.
  readonly matrix: readonly [number, number, number];
  // Alt satırın y'si.
  readonly footY: number;
}
export const RISK_WIDE: RiskLayout = {
  width: 600,
  height: 400,
  font: 13,
  labelX: 14,
  headY: 24,
  cards: [14, 314, 40, 96, 10],
  matrix: [352, 50, 46],
  footY: 380,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const RISK_NARROW: RiskLayout = {
  width: 400,
  height: 286,
  font: 11,
  labelX: 8,
  headY: 17,
  cards: [8, 232, 26, 74, 6],
  matrix: [256, 30, 27],
  footY: 276,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/risk-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  if (stage.show === 'hepsi')
    return {
      title: part('b-matris'),
      body: SCENARIOS.map((s, n) => {
        const r = p.ratings[s];
        return part('puan', { n: n + 1, s: `@${s}`, l: r.l, i: r.i, r: risk(r), b: `@b-${bandOf(risk(r))}` });
      }),
    };
  if (stage.show === 'onlem')
    return {
      title: part('b-onlem'),
      body: SCENARIOS.map((s, n) => {
        const r = p.ratings[s];
        const x = residual(s, p);
        if (!p.controls[s]) return part('onlemsiz', { n: n + 1, r: risk(r) });
        // Puan zaten 1 ise önlem onu daha aşağı indiremez; metin yalnız değişen puanı söyler.
        const dl = x.l !== r.l;
        const di = x.i !== r.i;
        return part(dl && di ? 'onlem-iki' : dl ? 'onlem-olasilik' : di ? 'onlem-etki' : 'onlem-etkisiz', {
          n: n + 1,
          c: `@c-${s}`,
          l0: r.l,
          l1: x.l,
          i0: r.i,
          i1: x.i,
          r: risk(x),
          b: `@b-${bandOf(risk(x))}`,
        });
      }),
    };
  const accepted = SCENARIOS.filter((s) => decisionOf(s, p) === 'kabul').length;
  return {
    title: part('b-karar'),
    body: [
      ...SCENARIOS.map((s, n) => part(decisionOf(s, p) === 'kabul' ? 'kabul' : 'azalt', { n: n + 1, r: risk(residual(s, p)), t: p.threshold })),
      part(accepted === SCENARIOS.length ? 'hepsi-kabul' : 'secenekler'),
    ],
  };
}

export interface RiskLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): RiskLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
