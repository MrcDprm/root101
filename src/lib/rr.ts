import type { LabText } from './deney.ts';
import {
  average,
  buildLab,
  busy,
  clockTimeline,
  metrics,
  part,
  percent,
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

// Round robin: dört iş sırayla dilim alır. Kişi dilimin uzunluğunu ve bağlam değiştirmenin bedelini seçer.
export const JOBS: readonly Job[] = [
  { name: 'A', arrive: 0, burst: 6 },
  { name: 'B', arrive: 0, burst: 3 },
  { name: 'C', arrive: 1, burst: 1 },
  { name: 'D', arrive: 2, burst: 4 },
];
export const QUANTA = [1, 2, 4, 8] as const;
export type Quantum = (typeof QUANTA)[number];
export const SWITCHES = [0, 1] as const;
export type Switch = (typeof SWITCHES)[number];
export type Params = { readonly dilim: Quantum; readonly gecis: Switch };
export const ALL_PARAMS: readonly Params[] = QUANTA.flatMap((dilim) => SWITCHES.map((gecis) => ({ dilim, gecis })));

export const run = (jobs: readonly Job[], quantum: number, cost: number): Schedule => schedule(jobs, { kind: 'rr', quantum }, cost);
export const simulate = (p: Params): Schedule => run(JOBS, p.dilim, p.gecis);

const r2 = (x: number) => Math.round(x * 100) / 100;
export function summary(p: Params) {
  const s = simulate(p);
  const m = metrics(s);
  return {
    end: s.end,
    util: percent(busy(s) / s.end),
    switches: s.switches,
    preemptions: s.events.filter((e) => e.kind === 'kesme').length,
    turnaround: r2(average(m.map((x) => x.turnaround))),
    waiting: r2(average(m.map((x) => x.waiting))),
    response: r2(average(m.map((x) => x.response))),
  };
}

const P = (dilim: Quantum, gecis: Switch): Params => ({ dilim, gecis });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P(2, 0) },
  { id: 'dilim', show: 'calisma', p: P(2, 0) },
  { id: 'kucuk', show: 'calisma', p: P(1, 0) },
  { id: 'buyuk', show: 'calisma', p: P(8, 0) },
  { id: 'bedel', show: 'calisma', p: P(1, 1) },
  { id: 'denge', show: 'calisma', p: P(4, 1) },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });
export const SPAN = Math.max(...ALL_PARAMS.map((p) => simulate(p).end));

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir', { list: JOBS.map((j) => `${j.name} ${j.burst} ms`).join('|') }), part('hazir-dilim', { q: p.dilim }), part(`hazir-gecis${p.gecis}`)],
    };
  const x = summary(p);
  const body = [part('sonuc', { e: x.end, s: x.switches }), part('sonuc-ort', { r: x.response, t: x.turnaround, u: x.util })];
  if (x.preemptions === 0) body.push(part('sonuc-fcfs'));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): PlanFrame {
  const s = simulate(stage.p);
  const k = shownTicks(stage.show, s.cells.length, q);
  return standardFrame(s, k, stage.show, {
    span: SPAN,
    cols: ['gelis', 'sure', 'bitis', 'donus', 'bekleme', 'yanit'],
    cpuNotes: (j, snap): Said[] => [
      { key: 'notes.dilim', vars: { u: snap.used, q: stage.p.dilim } },
      { key: 'notes.kalan', vars: { n: snap.left[j]! } },
    ],
  });
}

export const rrDef: PlanTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'dilim', options: QUANTA },
    { key: 'gecis', options: SWITCHES },
  ],
  cell: (p) => {
    const x = summary(p);
    return { key: 'olcut', vars: { r: x.response, t: x.turnaround, u: x.util } };
  },
};
