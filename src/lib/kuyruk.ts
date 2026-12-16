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
  type Policy,
  type Said,
  type Schedule,
  type Stage,
} from './planlama.ts';

// Çok düzeyli kuyruk: uzun bir toplu iş U ile üç kısa etkileşimli iş K1, K2, K3. Üst kuyruğun dilimi 3 ms, alt
// kuyruğunki 4 ms; üst kuyrukta iş varken alttaki çalışmaz. Kişi kuyruk yapısını ve K'ların geliş sıklığını seçer.
export const QUANTA = [3, 4] as const;
export const BOOST = 4;
export const BATCH = 0;
export const STARTS = { seyrek: [2, 9, 16], sik: [2, 5, 8] } as const;
export const SHAPES = ['sabit', 'geri', 'yukseltme'] as const;
export type Shape = (typeof SHAPES)[number];
export const PACES = ['seyrek', 'sik'] as const;
export type Pace = (typeof PACES)[number];
export type Params = { readonly yapi: Shape; readonly gelis: Pace };
export const ALL_PARAMS: readonly Params[] = SHAPES.flatMap((yapi) => PACES.map((gelis) => ({ yapi, gelis })));

// Sabit kuyrukta U alt, K'lar üst kuyruktadır; geri beslemede herkes üstte başlar ve level kullanılmaz.
export const jobsOf = (g: Pace): Job[] => [
  { name: 'U', arrive: 0, burst: 6, level: 1 },
  ...STARTS[g].map((arrive, i) => ({ name: `K${i + 1}`, arrive, burst: 3, level: 0 })),
];
export const policyOf = (y: Shape): Policy =>
  y === 'sabit' ? { kind: 'mlq', quanta: QUANTA } : { kind: 'mlfq', quanta: QUANTA, boost: y === 'yukseltme' ? BOOST : 0 };
export const simulate = (p: Params): Schedule => schedule(jobsOf(p.gelis), policyOf(p.yapi));

const r2 = (x: number) => Math.round(x * 100) / 100;
export function summary(p: Params) {
  const s = simulate(p);
  const m = metrics(s);
  const of = (kind: string) => s.events.find((e) => e.kind === kind && e.job === BATCH)?.t ?? null;
  return {
    order: s.cells.reduce<string[]>((o, c) => (c.job !== null && o.at(-1) !== s.jobs[c.job]!.name ? [...o, s.jobs[c.job]!.name] : o), []),
    batchWait: m[BATCH]!.waiting,
    shortWait: r2(average(m.filter((_, i) => i !== BATCH).map((x) => x.waiting))),
    downAt: of('dusme'),
    upAt: of('yukselme'),
    end: s.end,
  };
}

const P = (yapi: Shape, gelis: Pace): Params => ({ yapi, gelis });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P('sabit', 'seyrek') },
  { id: 'sabit', show: 'calisma', p: P('sabit', 'seyrek') },
  { id: 'aclik', show: 'calisma', p: P('sabit', 'sik') },
  { id: 'geri', show: 'calisma', p: P('geri', 'sik') },
  { id: 'yukseltme', show: 'calisma', p: P('yukseltme', 'sik') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });
export const SPAN = Math.max(...ALL_PARAMS.map((p) => simulate(p).end));

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir'), part('hazir-gelis', { t: STARTS[p.gelis].join('|') }), part(`hazir-${p.yapi}`, { b: BOOST })],
    };
  const x = summary(p);
  const body = [part('sonuc', { o: x.order.join(' > '), u: x.batchWait, k: x.shortWait })];
  if (x.downAt !== null) body.push(part('sonuc-dusme', { t: x.downAt }));
  if (x.upAt !== null) body.push(part('sonuc-yukselme', { t: x.upAt }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

export function frame(stage: Stage<Params>, q: number): PlanFrame {
  const s = simulate(stage.p);
  const k = shownTicks(stage.show, s.cells.length, q);
  return standardFrame(s, k, stage.show, {
    span: SPAN,
    cols: ['gelis', 'sure', 'duzey', 'bitis', 'bekleme', 'yanit'],
    rows: [
      { key: 'rows.ust', vars: { q: QUANTA[0] } },
      { key: 'rows.alt', vars: { q: QUANTA[1] } },
    ],
    note: () => null,
    cpuNotes: (j, snap): Said[] => [
      { key: 'notes.dilim', vars: { u: snap.used, q: QUANTA[snap.level[j]!]! } },
      { key: 'notes.kalan', vars: { n: snap.left[j]! } },
    ],
  });
}

export const kuyrukDef: PlanTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'yapi', options: SHAPES },
    { key: 'gelis', options: PACES },
  ],
  cell: (p) => {
    const x = summary(p);
    return { key: 'olcut', vars: { u: x.batchWait, k: x.shortWait } };
  },
};
