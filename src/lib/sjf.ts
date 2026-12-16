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

// FCFS ve SJF: dört iş geliş sırasıyla, en kısa iş önce ya da en kısa kalan süre önce çalışır. İşler ya aynı anda
// gelir ya da A önde olmak üzere birer ms arayla.
export const BURSTS = [8, 4, 1, 2] as const;
export const NAMES = ['A', 'B', 'C', 'D'] as const;
export const METHODS = ['fcfs', 'sjf', 'srtf'] as const;
export type Method = (typeof METHODS)[number];
export const ARRIVALS = ['ayni', 'farkli'] as const;
export type Arrival = (typeof ARRIVALS)[number];
export type Params = { readonly yontem: Method; readonly gelis: Arrival };
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((yontem) => ARRIVALS.map((gelis) => ({ yontem, gelis })));

export const jobsOf = (a: Arrival): Job[] => NAMES.map((name, i) => ({ name, arrive: a === 'ayni' ? 0 : i, burst: BURSTS[i]! }));
export const simulate = (p: Params): Schedule => schedule(jobsOf(p.gelis), { kind: p.yontem });

const r2 = (x: number) => Math.round(x * 100) / 100;
export function summary(p: Params) {
  const s = simulate(p);
  const m = metrics(s);
  return {
    order: s.cells.reduce<string[]>((o, c) => (c.job !== null && o.at(-1) !== s.jobs[c.job]!.name ? [...o, s.jobs[c.job]!.name] : o), []),
    waiting: r2(average(m.map((x) => x.waiting))),
    turnaround: r2(average(m.map((x) => x.turnaround))),
    response: r2(average(m.map((x) => x.response))),
    preemptions: s.events.filter((e) => e.kind === 'kesme').length,
  };
}

const P = (yontem: Method, gelis: Arrival): Params => ({ yontem, gelis });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('fcfs', 'ayni') },
  { id: 'konvoy', show: 'calisma', p: P('fcfs', 'ayni') },
  { id: 'sjf', show: 'calisma', p: P('sjf', 'ayni') },
  { id: 'gec', show: 'calisma', p: P('sjf', 'farkli') },
  { id: 'srtf', show: 'calisma', p: P('srtf', 'farkli') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });
export const SPAN = Math.max(...ALL_PARAMS.map((p) => simulate(p).end));

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir', { list: jobsOf(p.gelis).map((j) => `${j.name} ${j.burst} ms`).join('|') }), part(`hazir-${p.gelis}`), part(`hazir-${p.yontem}`)],
    };
  const x = summary(p);
  const body = [part('sonuc', { o: x.order.join(' > '), w: x.waiting, t: x.turnaround })];
  if (x.preemptions > 0) body.push(part('sonuc-kesme', { k: x.preemptions, r: x.response }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): PlanFrame {
  const s = simulate(stage.p);
  const k = shownTicks(stage.show, s.cells.length, q);
  return standardFrame(s, k, stage.show, {
    span: SPAN,
    cols: ['gelis', 'sure', 'bitis', 'donus', 'bekleme', 'yanit'],
    cpuNotes: (j, snap): Said[] => [{ key: 'notes.kalan', vars: { n: snap.left[j]! } }],
  });
}

export const sjfDef: PlanTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yontem', options: METHODS },
    { key: 'gelis', options: ARRIVALS },
  ],
  cell: (p) => {
    const x = summary(p);
    return { key: 'olcut', vars: { w: x.waiting, t: x.turnaround } };
  },
};
