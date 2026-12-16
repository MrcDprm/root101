import type { LabText } from './deney.ts';
import {
  average,
  buildLab,
  clockTimeline,
  metrics,
  part,
  schedule,
  shownTicks,
  standardFrame,
  type Job,
  type PlanFrame,
  type PlanTopicDef,
  type Said,
  type Schedule,
  type Stage,
} from './planlama.ts';

// Öncelikli planlama: küçük sayı yüksek önceliktir. Düşük öncelikli B, sonradan gelen yüksek öncelikli işler yüzünden
// sona kalır. Kişi kesen ya da kesmeyen sürümü ve yaşlanmayı seçer; yaşlanmada kuyrukta her 2 ms bekleyen işin
// önceliği bir artar. Eşit öncelikte kuyrukta önde olan seçilir.
export const JOBS: readonly Job[] = [
  { name: 'A', arrive: 0, burst: 3, prio: 1 },
  { name: 'B', arrive: 0, burst: 2, prio: 3 },
  { name: 'C', arrive: 1, burst: 3, prio: 0 },
  { name: 'D', arrive: 4, burst: 3, prio: 0 },
];
export const LOW = 1;
export const AGING_STEP = 2;
export const PREEMPTS = ['kesmez', 'kesen'] as const;
export type Preempt = (typeof PREEMPTS)[number];
export const AGINGS = [0, AGING_STEP] as const;
export type Aging = (typeof AGINGS)[number];
export type Params = { readonly kesme: Preempt; readonly yaslanma: Aging };
export const ALL_PARAMS: readonly Params[] = PREEMPTS.flatMap((kesme) => AGINGS.map((yaslanma) => ({ kesme, yaslanma })));

export const simulate = (p: Params): Schedule => schedule(JOBS, { kind: 'prio', preempt: p.kesme === 'kesen', aging: p.yaslanma });

const r2 = (x: number) => Math.round(x * 100) / 100;
export function summary(p: Params) {
  const s = simulate(p);
  const m = metrics(s);
  return {
    order: s.cells.reduce<string[]>((o, c) => (c.job !== null && o.at(-1) !== s.jobs[c.job]!.name ? [...o, s.jobs[c.job]!.name] : o), []),
    waits: m.map((x) => x.waiting),
    waiting: r2(average(m.map((x) => x.waiting))),
    preemptions: s.events.filter((e) => e.kind === 'kesme').length,
    // Yaşlanmayla B'nin önceliğinin 0'a indiği an; yaşlanma yoksa null.
    topAt: s.events.find((e) => e.kind === 'yaslanma' && e.job === LOW && e.value === 0)?.t ?? null,
  };
}

const P = (kesme: Preempt, yaslanma: Aging): Params => ({ kesme, yaslanma });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('kesmez', 0) },
  { id: 'kesmez', show: 'calisma', p: P('kesmez', 0) },
  { id: 'kesen', show: 'calisma', p: P('kesen', 0) },
  { id: 'yaslanma', show: 'calisma', p: P('kesen', AGING_STEP) },
  { id: 'kesmez-yaslanma', show: 'calisma', p: P('kesmez', AGING_STEP) },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });
export const SPAN = Math.max(...ALL_PARAMS.map((p) => simulate(p).end));

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [
        part('hazir', { list: JOBS.map((j) => `${j.name} ${j.prio}`).join('|') }),
        part(`hazir-${p.kesme}`),
        part(p.yaslanma > 0 ? 'hazir-yaslanma' : 'hazir-yaslanmasiz', { a: p.yaslanma }),
      ],
    };
  const x = summary(p);
  const body = [part('sonuc', { o: x.order.join(' > '), b: x.waits[LOW]!, w: x.waiting })];
  if (x.preemptions > 0) body.push(part('sonuc-kesme', { k: x.preemptions }));
  if (x.topAt !== null) body.push(part('sonuc-yaslanma', { t: x.topAt }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): PlanFrame {
  const s = simulate(stage.p);
  const k = shownTicks(stage.show, s.cells.length, q);
  return standardFrame(s, k, stage.show, {
    span: SPAN,
    cols: ['gelis', 'sure', 'oncelik', 'bitis', 'bekleme', 'yanit'],
    note: (j, snap) => ({ key: 'notes.pr', vars: { n: snap.prio[j]! } }),
    cpuNotes: (j, snap): Said[] => [
      { key: 'notes.oncelik', vars: { n: snap.prio[j]! } },
      { key: 'notes.kalan', vars: { n: snap.left[j]! } },
    ],
  });
}

export const oncelikDef: PlanTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'kesme', options: PREEMPTS },
    { key: 'yaslanma', options: AGINGS },
  ],
  cell: (p) => {
    const x = summary(p);
    return { key: 'olcut', vars: { b: x.waits[LOW]!, w: x.waiting } };
  },
};
