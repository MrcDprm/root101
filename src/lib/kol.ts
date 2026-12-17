import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// İki kollu deney konularının ortak iskeleti: CPU planlama ve bellek yönetimi üniteleri kullanır. Ders aşamalardan
// oluşur; her aşama bir ayar ve iki gösterimden biridir: hazırlık ya da benzetimin adım adım çalışması. Kişi sahnede bir
// parça seçip konunun iki kolundan birini değiştirince aynı aşamalar o ayarla yeniden kurulur.

export type Show = 'hazir' | 'calisma';
export interface Stage<P> {
  readonly id: string;
  readonly show: Show;
  readonly p: P;
}
export const experimentStages = <P>(p: P): Stage<P>[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'calisma', show: 'calisma', p },
];

export const STEP_MS = 8000;
export const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export const FADE = 0.12;
export interface Frame<P> {
  readonly step: number;
  readonly stage: Stage<P>;
  readonly fade: number;
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt<P>(stages: readonly Stage<P>[], now: number): Frame<P> {
  const lastStep = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), lastStep);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage<P>;
  if (step === 0) return { step, stage, fade: 1, q: 1 };
  return { step, stage, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.95 - FADE)) };
}
// Çalışma aşamasında kaç adımın göründüğü; hazırlıkta hiçbiri.
export const shownTicks = (show: Show, n: number, q: number) => (show === 'calisma' ? Math.min(n, Math.floor(q * n + 1e-9)) : 0);

export const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
export interface Lab<P> {
  readonly p: P;
  readonly stages: readonly Stage<P>[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function buildLab<P>(p: P, prefix: string, text: (stage: Stage<P>) => LabText): Lab<P> {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(text) };
}

// Sahnede yazılacak bir metin: anahtar ve değişkenler; dili sahne seçer.
export interface Said {
  readonly key: string;
  readonly vars?: Readonly<Record<string, string | number>>;
}

// Bir konunun oynatıcıya verdiği her şey. İlk kol sonuç tablosunun satırları, ikincisi sütunlarıdır.
export type ParamValue = string | number;
export interface Lever<P> {
  readonly key: keyof P & string;
  readonly options: readonly ParamValue[];
}
export interface TopicDef<P, F> {
  readonly lesson: () => { readonly stages: readonly Stage<P>[]; readonly timeline: Timeline };
  readonly experiment: (p: P, prefix: string) => Lab<P>;
  readonly frame: (stage: Stage<P>, q: number) => F;
  readonly levers: readonly [Lever<P>, Lever<P>];
  // Sonuç tablosunun hücresi; anahtar konunun controls.cells yazılarındandır.
  readonly cell: (p: P) => Said;
}
// Konunun metinleri: oynatıcının kullandığı kısım.
export interface TopicTexts {
  readonly and: string;
  readonly hint: string;
  readonly names: Readonly<Record<string, string>>;
  readonly foot: { readonly hazir: string; readonly calisma: string };
  readonly controls: {
    readonly levers: Readonly<Record<string, { readonly label: string; readonly options: Readonly<Record<string, string>> }>>;
    readonly now: string;
    readonly table: string;
    readonly cells: Readonly<Record<string, string>>;
  };
  readonly steps: Readonly<Record<string, string>>;
}
