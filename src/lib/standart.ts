import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Güvenlik standartları ve ISO/IEC 27001. Bir şirket bilgi güvenliği yönetim sistemini, BGYS'yi, PUKÖ döngüsüyle
// işletir: Planla, Uygula, Kontrol et, Önlem al. Planla adımında riskler değerlendirilir ve Ek A'daki 93 kontrolden
// uygun olanlar seçilir; seçilenler ve seçilmeyenler gerekçesiyle Uygulanabilirlik Bildirgesi'ne yazılır. Bir olay
// eksik kontrolü gösterir; Önlem al adımı onu ekler ve döngü yeniden başlar. Ek A'nın 2022 sürümünde dört tema vardır.

export const PHASES = ['planla', 'uygula', 'kontrol', 'onlem'] as const;
export type Phase = (typeof PHASES)[number];
export const THEMES = ['kurumsal', 'insan', 'fiziksel', 'teknolojik'] as const;
export type Theme = (typeof THEMES)[number];
// Ek A'daki kontrol sayıları, ISO/IEC 27001:2022.
export const THEME_COUNTS: Readonly<Record<Theme, number>> = { kurumsal: 37, insan: 8, fiziksel: 14, teknolojik: 34 };

// Sahnedeki altı kontrol; numaraları Ek A'dakilerdir.
export const CONTROLS = ['5.15', '6.3', '7.2', '8.5', '8.13', '8.24'] as const;
export type Control = (typeof CONTROLS)[number];
export const THEME_OF: Readonly<Record<Control, Theme>> = {
  '5.15': 'kurumsal',
  '6.3': 'insan',
  '7.2': 'fiziksel',
  '8.5': 'teknolojik',
  '8.13': 'teknolojik',
  '8.24': 'teknolojik',
};
// Dersin şirketinin Planla adımında seçtiği kontroller; dizüstü bilgisayarlar düşük riskli sayılmış, 8.24 seçilmemiş.
export const PLANNED: readonly Control[] = ['5.15', '6.3', '7.2', '8.5', '8.13'];

export const INCIDENTS = ['laptop', 'oltalama', 'fidye', 'kapi'] as const;
export type Incident = (typeof INCIDENTS)[number];

// Bir kontrolün bir olayın zararına etkisi: önler, azaltır ya da etkisizdir. Kontroller olayın kendisini her zaman
// durdurmaz; dizüstü yine kaybolabilir, ama zararı, örneğin verinin sızmasını önler.
export type Effect = 'onler' | 'azaltir' | 'etkisiz';
// Kayıp dizüstüde disk şifreleme veriyi okunmaz tutar. Oltalamada ikinci adım çalınan parolayla girişi durdurur;
// eğitim tıklamayı, en az yetki girilen hesabın zararını azaltır. Fidye yazılımında yedek dosyaları geri getirir,
// eğitim bulaşmayı azaltır. Kapıdan sızmada fiziksel giriş kontrolü yabancıyı durdurur, eğitimli çalışan da kapıyı
// tutmaz.
const EFFECTS: Readonly<Record<Incident, Partial<Record<Control, Effect>>>> = {
  laptop: { '8.24': 'onler' },
  oltalama: { '8.5': 'onler', '6.3': 'azaltir', '5.15': 'azaltir' },
  fidye: { '8.13': 'onler', '6.3': 'azaltir' },
  kapi: { '7.2': 'onler', '6.3': 'azaltir' },
};
export const effectOf = (incident: Incident, control: Control): Effect => EFFECTS[incident][control] ?? 'etkisiz';
// Olayın zararını asıl önleyen kontrol.
export const bestFor = (incident: Incident): Control => CONTROLS.find((c) => effectOf(incident, c) === 'onler')!;
// Bir sonraki Kontrol et adımında zararın durumu: önlendi, azaldı ya da sürdü.
export type Outcome = 'onlendi' | 'azaldi' | 'surdu';
const OUTCOME: Readonly<Record<Effect, Outcome>> = { onler: 'onlendi', azaltir: 'azaldi', etkisiz: 'surdu' };
export const outcomeOf = (incident: Incident, control: Control): Outcome => OUTCOME[effectOf(incident, control)];

export interface Params {
  readonly incident: Incident;
  readonly control: Control;
}
export const DEFAULTS: Params = { incident: 'laptop', control: '8.24' };
export const ALL_PARAMS: readonly Params[] = INCIDENTS.flatMap((incident) => CONTROLS.map((control) => ({ incident, control })));

// Sahnede ne görünür:
// bos: döngü durgun, kontroller seçilmemiş. plan: risk değerlendirmesi kontrolleri seçer. uygula: seçilenler işler.
// olay: bir olay olur. kontrol: olay kaydı incelenir, eksik kontrol bulunur. onlem: eksik kontrol eklenir.
// belge: dış denetim ve belge. Deneyde: olay, onlem ve sonuc; sonuçta her kontrolün bu olaya etkisi görünür.
export type Show = 'bos' | 'plan' | 'uygula' | 'olay' | 'kontrol' | 'onlem' | 'belge' | 'sonuc';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly lab: boolean;
  readonly p: Params;
}
const L = (id: string, show: Show): Stage => ({ id, show, lab: false, p: DEFAULTS });
export const LESSON_STAGES: readonly Stage[] = [
  L('kurulum', 'bos'),
  L('planla', 'plan'),
  L('uygula', 'uygula'),
  L('olay', 'olay'),
  L('kontrol', 'kontrol'),
  L('onlem', 'onlem'),
  L('belge', 'belge'),
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'olay', show: 'olay', lab: true, p },
  { id: 'onlem', show: 'onlem', lab: true, p },
  { id: 'sonuc', show: 'sonuc', lab: true, p },
];

// Her görünümde döngünün etkin adımı; boş sahnede ve belgede hiçbiri.
export const PHASE_OF: Readonly<Record<Show, Phase | null>> = {
  bos: null,
  plan: 'planla',
  uygula: 'uygula',
  olay: 'uygula',
  kontrol: 'kontrol',
  onlem: 'onlem',
  belge: null,
  sonuc: 'kontrol',
};

// Bir kontrol satırının etiketi: seçildi, seçilmedi, eksik, eklendi ya da sonuçta bu olaya etkisi. Etiketsiz satırda
// yalnızca kontrolün adı görünür.
export type Tag = 'secildi' | 'secilmedi' | 'eksik' | 'eklendi' | Effect | null;
export function tagOf(st: Stage, c: Control): Tag {
  const s = st.show;
  if (st.lab) {
    if (s === 'olay') return null;
    if (s === 'onlem') return c === st.p.control ? 'eklendi' : null;
    return effectOf(st.p.incident, c);
  }
  if (s === 'bos') return null;
  const planned = PLANNED.includes(c);
  if (planned) return 'secildi';
  if (s === 'kontrol') return 'eksik';
  if (s === 'onlem' || s === 'belge') return 'eklendi';
  return 'secilmedi';
}

// Olay kaydının satırları; her satır bir anahtar ve bir değerdir. Değerler sahnede adlara çevrilir.
export type RecordRow =
  | { readonly key: 'olay'; readonly incident: Incident }
  | { readonly key: 'eksik' | 'onlem'; readonly control: Control }
  | { readonly key: 'sonuc'; readonly outcome: Outcome }
  | { readonly key: 'belge' };
export function recordOf(st: Stage): RecordRow[] {
  const p = st.p;
  const s = st.show;
  if (st.lab) {
    const rows: RecordRow[] = [{ key: 'olay', incident: p.incident }];
    if (s === 'olay') return rows;
    rows.push({ key: 'onlem', control: p.control });
    if (s === 'sonuc') rows.push({ key: 'sonuc', outcome: outcomeOf(p.incident, p.control) });
    return rows;
  }
  if (s === 'bos' || s === 'plan' || s === 'uygula') return [];
  const rows: RecordRow[] = [{ key: 'olay', incident: 'laptop' }];
  if (s === 'olay') return rows;
  rows.push({ key: 'eksik', control: '8.24' });
  if (s === 'kontrol') return rows;
  rows.push({ key: 'onlem', control: '8.24' });
  if (s === 'belge') rows.push({ key: 'belge' });
  return rows;
}

export const STEP_MS = 4000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// Adım içindeki zamanlama: ilk FADE kadarında sahne yeni duruma geçer, sonra q 0'dan 1'e ilerler.
export const FADE = 0.12;
// İşaret döngüde önceki adımdan yenisine bu süre içinde gider; satır etiketleri ve kayıt satırları sırayla gelir.
export const MOVE_END = 0.3;
export const tagAt = (k: number) => 0.2 + k * 0.1;
export const recordAt = (k: number) => 0.35 + k * 0.18;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  readonly fade: number;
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
  return { step, stage, prev, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.95 - FADE)) };
}
// Döngüdeki işaretin yeri, adım sırası cinsinden: 0 Planla, 1 Uygula, 2 Kontrol et, 3 Önlem al. Önceki adımdan
// yenisine hep ileri gider; Önlem al'dan Planla'ya geçiş döngüyü kapatır. Etkin adım yoksa işaret yoktur.
export function markerAt(f: Frame): number | null {
  const to = PHASE_OF[f.stage.show];
  if (to === null) return null;
  const b = PHASES.indexOf(to);
  const fromPhase = PHASE_OF[f.prev.show];
  if (fromPhase === null || f.step === 0) return b;
  const a = PHASES.indexOf(fromPhase);
  const target = b >= a ? b : b + PHASES.length;
  const t = clamp01(f.q / MOVE_END);
  return (a + (target - a) * t) % PHASES.length;
}

export interface StandartLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1.
  readonly cycle: readonly [number, number, number, number];
  readonly controls: readonly [number, number, number, number];
  readonly record: readonly [number, number, number, number];
  // Kontrol satırlarının ve kayıt satırlarının aralığı, tema etiketlerinin yüksekliği ve kayıtta anahtar sütunu.
  readonly lineH: number;
  readonly recordLineH: number;
  readonly chipH: number;
  readonly keyCol: number;
  readonly pad: number;
  readonly footY: number;
}
export const STANDART_WIDE: StandartLayout = {
  width: 600,
  height: 400,
  font: 13,
  cycle: [14, 234, 14, 244],
  controls: [246, 586, 14, 244],
  record: [14, 586, 254, 370],
  lineH: 24,
  recordLineH: 19,
  chipH: 18,
  keyCol: 90,
  pad: 10,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır: döngü ve olay
// kaydı yan yana, kontroller altta.
export const STANDART_NARROW: StandartLayout = {
  width: 400,
  height: 290,
  font: 11,
  cycle: [8, 176, 8, 130],
  controls: [8, 392, 138, 274],
  record: [184, 392, 8, 130],
  lineH: 15,
  recordLineH: 20,
  chipH: 14,
  keyCol: 60,
  pad: 7,
  footY: 286,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Kutunun başlığının y'si.
export const titleY = (v: StandartLayout, box: readonly [number, number, number, number]) => box[2] + v.pad + v.font;
// Olay kaydının k. satırı; başlığın altından başlar.
export const recordY = (v: StandartLayout, k: number) => titleY(v, v.record) + (k + 1) * v.recordLineH;

// Deneyin adım metinleri; anahtarlar src/i18n/standart-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { incident, control } = stage.p;
  if (stage.show === 'olay') return { title: part(`o-${incident}`), body: [part(`olay-${incident}`), part('kayit')] };
  if (stage.show === 'onlem')
    return { title: part('b-onlem'), body: [part('secim', { c: `@c-${control}`, t: `@t-${THEME_OF[control]}` })] };
  const outcome = outcomeOf(incident, control);
  const body = [part(`sonuc-${outcome}`, { c: `@c-${control}` })];
  if (outcome !== 'onlendi') body.push(part('asil', { c: `@c-${bestFor(incident)}` }));
  return { title: part(`s-${outcome}`), body };
}

export interface StandartLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): StandartLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
