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
  type Policy,
  type Schedule,
  type Said,
  type Stage,
} from './planlama.ts';

// Planlama ölçütleri: aynı dört iş üç yöntemle çalıştırılır ve işlemci kullanımı, verim, dönüş, bekleme ve yanıt
// süreleri karşılaştırılır. Bağlam değiştirmenin bedeli açılınca her geçiş 1 ms boşa gider.
export const JOBS: readonly Job[] = [
  { name: 'A', arrive: 0, burst: 7 },
  { name: 'B', arrive: 1, burst: 3 },
  { name: 'C', arrive: 2, burst: 1 },
  { name: 'D', arrive: 3, burst: 2 },
];
export const QUANTUM = 2;
export const METHODS = ['fcfs', 'sjf', 'rr'] as const;
export type Method = (typeof METHODS)[number];
export const SWITCHES = [0, 1] as const;
export type Switch = (typeof SWITCHES)[number];
export type Params = { readonly yontem: Method; readonly gecis: Switch };
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((yontem) => SWITCHES.map((gecis) => ({ yontem, gecis })));

export const policyOf = (m: Method): Policy => (m === 'rr' ? { kind: 'rr', quantum: QUANTUM } : { kind: m });
export const simulate = (p: Params): Schedule => schedule(JOBS, policyOf(p.yontem), p.gecis);

const r2 = (x: number) => Math.round(x * 100) / 100;
// Bir planın ölçütleri; metinler ve testler buradan okur.
export function summary(p: Params) {
  const s = simulate(p);
  const m = metrics(s);
  return {
    end: s.end,
    busy: busy(s),
    util: percent(busy(s) / s.end),
    throughput: r2(JOBS.length / s.end),
    turnaround: r2(average(m.map((x) => x.turnaround))),
    waiting: r2(average(m.map((x) => x.waiting))),
    response: r2(average(m.map((x) => x.response))),
    switches: s.switches,
    lost: s.end - busy(s),
  };
}

const P = (yontem: Method, gecis: Switch): Params => ({ yontem, gecis });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('fcfs', 0) },
  { id: 'fcfs', show: 'calisma', p: P('fcfs', 0) },
  { id: 'sjf', show: 'calisma', p: P('sjf', 0) },
  { id: 'rr', show: 'calisma', p: P('rr', 0) },
  { id: 'gecis', show: 'calisma', p: P('rr', 1) },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// Çizelgenin ölçeği: en uzun süren ayar.
export const SPAN = Math.max(...ALL_PARAMS.map((p) => simulate(p).end));

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir', { list: JOBS.map((j) => `${j.name} ${j.burst} ms`).join('|') }), part(`hazir-${p.yontem}`, { q: QUANTUM }), part(`hazir-gecis${p.gecis}`)],
    };
  const x = summary(p);
  const body = [part('sonuc', { n: JOBS.length, e: x.end, x: x.throughput, u: x.util }), part('sonuc-ort', { t: x.turnaround, w: x.waiting, r: x.response })];
  if (p.gecis > 0) body.push(part('sonuc-gecis', { s: x.switches, g: x.lost }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): PlanFrame {
  const s = simulate(stage.p);
  const k = shownTicks(stage.show, s.cells.length, q);
  return standardFrame(s, k, stage.show, {
    span: SPAN,
    cols: ['gelis', 'sure', 'bitis', 'donus', 'bekleme', 'yanit'],
    cpuNotes: (j, snap): Said[] =>
      stage.p.yontem === 'rr'
        ? [{ key: 'notes.dilim', vars: { u: snap.used, q: QUANTUM } }, { key: 'notes.kalan', vars: { n: snap.left[j]! } }]
        : [{ key: 'notes.kalan', vars: { n: snap.left[j]! } }],
  });
}

export const olcutDef: PlanTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yontem', options: METHODS },
    { key: 'gecis', options: SWITCHES },
  ],
  cell: (p) => {
    const x = summary(p);
    return { key: 'olcut', vars: { t: x.turnaround, r: x.response, u: x.util } };
  },
};
