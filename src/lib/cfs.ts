import type { LabText } from './deney.ts';
import { buildLab, clockTimeline, part, percent, shownTicks, type Cell, type PlanFrame, type PlanTopicDef, type Said, type Stage } from './planlama.ts';

// Linux CFS'nin sade bir benzetimi. Üç iş hep çalışmaya hazırdır ve bitmez; soru, işlemcinin onlara nasıl
// paylaştırıldığıdır. Her işin bir sanal çalışma süresi, vruntime'ı vardır. İş 1 ms çalışınca vruntime'ı
// 1024 bölü ağırlık kadar artar; nice 0'da ağırlık 1024'tür, yani vruntime gerçek süreyle aynı hızda ilerler.
// Planlayıcı her seferinde vruntime'ı en küçük işi seçer ve ona hedef gecikmenin ağırlığı oranındaki payını,
// dilimini verir. Sonradan gelen iş ya o anki en küçük vruntime'la, min_vruntime ile ya da sıfırla başlar.
//
// Basitleştirmeler: zaman 1 ms'lik adımlarla ilerler, dilim tam ms'ye yuvarlanır ve en az 1 ms'dir, uyuyan iş yoktur.
// Yeni gelen iş, vruntime'ı çalışanınkinden GRANULARITY'den fazla küçükse çalışanı hemen keser.

export const LATENCY = 6;
export const GRANULARITY = 1;
export const WINDOW = 24;
export const BASE_WEIGHT = 1024;
// Linux'un sched_prio_to_weight tablosundan üç değer.
export const WEIGHT: Readonly<Record<number, number>> = { [-5]: 3121, 0: 1024, 5: 335 };
export const NICES = [0, 5, -5] as const;
export type Nice = (typeof NICES)[number];
export const STARTS = ['min', 'sifir'] as const;
export type Start = (typeof STARTS)[number];
export type Params = { readonly nice: Nice; readonly yeni: Start };
export const ALL_PARAMS: readonly Params[] = NICES.flatMap((nice) => STARTS.map((yeni) => ({ nice, yeni })));

export interface Task {
  readonly name: string;
  readonly arrive: number;
  readonly nice: number;
}
export const NEWCOMER = 2;
export const tasksOf = (p: Params): Task[] => [
  { name: 'A', arrive: 0, nice: 0 },
  { name: 'B', arrive: 0, nice: p.nice },
  { name: 'C', arrive: 12, nice: 0 },
];

export interface CfsSnap {
  // vruntime sırasıyla bekleyen işler; ağacın en solundaki ilk sıradadır.
  readonly queue: readonly number[];
  readonly run: number | null;
  readonly vr: readonly number[];
  readonly ran: readonly number[];
  readonly used: number;
  readonly slice: number;
}
export type CfsEvKind = 'gelis' | 'sec' | 'dilim' | 'kesme';
export interface CfsEv {
  readonly t: number;
  readonly kind: CfsEvKind;
  readonly job: number;
  readonly value?: number;
}
export interface CfsRun {
  readonly tasks: readonly Task[];
  readonly cells: readonly Cell[];
  readonly snaps: readonly CfsSnap[];
  readonly events: readonly CfsEv[];
  readonly switches: number;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
export const sliceOf = (w: number, total: number) => Math.max(1, Math.round((LATENCY * w) / total));

export function simulate(p: Params): CfsRun {
  const tasks = tasksOf(p);
  const w = tasks.map((t) => WEIGHT[t.nice]!);
  const vr = tasks.map(() => 0);
  const ran = tasks.map(() => 0);
  const here = tasks.map(() => false);
  let run: number | null = null;
  let used = 0;
  let slice = 0;
  let last: number | null = null;
  let switches = 0;
  const cells: Cell[] = [];
  const events: CfsEv[] = [];
  const snaps: CfsSnap[] = [];
  const queue = () =>
    tasks
      .map((_, i) => i)
      .filter((i) => here[i] && i !== run)
      .sort((a, b) => vr[a]! - vr[b]! || a - b);
  const snap = (): CfsSnap => ({ queue: queue(), run, vr: vr.map(r2), ran: [...ran], used, slice });
  for (let t = 0; t < WINDOW; t++) {
    tasks.forEach((task, i) => {
      if (task.arrive !== t) return;
      const ready = tasks.map((_, k) => k).filter((k) => here[k]);
      vr[i] = p.yeni === 'min' && ready.length > 0 ? Math.min(...ready.map((k) => vr[k]!)) : 0;
      here[i] = true;
      events.push({ t, kind: 'gelis', job: i, value: r2(vr[i]!) });
      if (run !== null && vr[run]! - vr[i]! > GRANULARITY) {
        events.push({ t, kind: 'kesme', job: run });
        run = null;
      }
    });
    if (t === 0) snaps.push(snap());
    if (run !== null && used >= slice) {
      events.push({ t, kind: 'dilim', job: run });
      run = null;
    }
    if (run === null) {
      const j = queue()[0]!;
      const total = tasks.reduce((s, _, k) => s + (here[k] ? w[k]! : 0), 0);
      run = j;
      used = 0;
      slice = sliceOf(w[j]!, total);
      if (last !== null && last !== j) switches++;
      last = j;
      events.push({ t, kind: 'sec', job: j, value: slice });
    }
    const j: number = run;
    cells.push({ kind: 'is', job: j });
    vr[j] = vr[j]! + BASE_WEIGHT / w[j]!;
    ran[j] = ran[j]! + 1;
    used++;
    snaps.push(snap());
  }
  return { tasks, cells, snaps, events, switches };
}

// Bir işin payı, geldiğinden beri geçen sürenin ne kadarında çalıştığıdır.
export function summary(p: Params) {
  const s = simulate(p);
  const ran = s.snaps.at(-1)!.ran;
  return {
    ran,
    share: s.tasks.map((t, i) => percent(ran[i]! / (WINDOW - t.arrive))),
    vr: s.snaps.at(-1)!.vr,
    switches: s.switches,
    // Yeni gelen işin, gelişinden sonra kesintisiz çalıştığı süre.
    streak: (() => {
      const from = s.tasks[NEWCOMER]!.arrive;
      let n = 0;
      while (from + n < WINDOW && s.cells[from + n]!.job === NEWCOMER) n++;
      return n;
    })(),
    // Yeni gelen iş varken A ile B'nin çalıştığı süre.
    others: s.cells.slice(s.tasks[NEWCOMER]!.arrive).filter((c) => c.job !== NEWCOMER).length,
  };
}

const P = (nice: Nice, yeni: Start): Params => ({ nice, yeni });
export const LESSON_STAGES: readonly Stage<Params>[] = [
  { id: 'kurulum', show: 'hazir', p: P(0, 'min') },
  { id: 'esit', show: 'calisma', p: P(0, 'min') },
  { id: 'nice', show: 'calisma', p: P(5, 'min') },
  { id: 'eksi', show: 'calisma', p: P(-5, 'min') },
  { id: 'sifir', show: 'calisma', p: P(0, 'sifir') },
];
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

const shareVars = (p: Params) => {
  const x = summary(p).share;
  return { a: x[0]!, b: x[1]!, c: x[2]! };
};

export function stageText(stage: Stage<Params>): LabText {
  const p = stage.p;
  if (stage.show === 'hazir')
    return {
      title: part('b-hazir'),
      body: [part('hazir', { n: p.nice, w: WEIGHT[p.nice]! }), part(`hazir-${p.yeni}`, { t: tasksOf(p)[NEWCOMER]!.arrive })],
    };
  const x = summary(p);
  const body = [part('sonuc', { e: WINDOW, ...shareVars(p) }), part('sonuc-vr', { a: x.vr[0]!, b: x.vr[1]!, c: x.vr[2]! })];
  if (x.streak >= LATENCY) body.push(part('sonuc-tekel', { k: x.streak }));
  return { title: part('b-calisma'), body };
}
export const experiment = (p: Params, prefix = 'deney-') => buildLab(p, prefix, stageText);

const EVENT_RANK: Readonly<Record<CfsEvKind, number>> = { kesme: 0, gelis: 1, sec: 2, dilim: 3 };
export function frame(stage: Stage<Params>, q: number): PlanFrame {
  const s = simulate(stage.p);
  const k = shownTicks(stage.show, s.cells.length, q);
  const snap = s.snaps[k]!;
  const done = stage.show === 'calisma' && k === s.cells.length;
  const at = k === 0 ? [] : s.events.filter((e) => e.t === k - 1);
  const ev = at.reduce<CfsEv | null>((b, e) => (b === null || EVENT_RANK[e.kind] < EVENT_RANK[b.kind] ? e : b), null);
  const arrived = (i: number) => s.tasks[i]!.arrive <= Math.max(0, k - 1) || (k === 0 && s.tasks[i]!.arrive === 0);
  const event: Said | null = ev
    ? { key: `cfs.${ev.kind}`, vars: { j: s.tasks[ev.job]!.name, v: ev.value ?? '' } }
    : null;
  return {
    jobs: s.tasks.map((t) => t.name),
    span: WINDOW,
    arrivals: s.tasks.map((t) => t.arrive),
    cells: s.cells.slice(0, k),
    waits: s.cells.slice(0, k).map((c, t) => s.tasks.map((task, i) => task.arrive <= t && c.job !== i)),
    queues: [{ label: { key: 'rows.agac' }, items: snap.queue.map((job) => ({ job, note: { key: 'notes.vr', vars: { n: snap.vr[job]! } } })) }],
    cpu: {
      job: snap.run,
      switching: false,
      notes:
        snap.run === null
          ? []
          : [
              { key: 'notes.dilim', vars: { u: snap.used, q: snap.slice } },
              { key: 'notes.vruntime', vars: { n: snap.vr[snap.run]! } },
            ],
    },
    time: k,
    event,
    table: {
      cols: ['nice', 'agirlik', 'vruntime', 'calisma', 'pay'],
      rows: s.tasks.map((t, i) =>
        arrived(i)
          ? [t.nice, WEIGHT[t.nice]!, snap.vr[i]!, snap.ran[i]!, k > t.arrive ? percent(snap.ran[i]! / (k - t.arrive)) : null]
          : [t.nice, WEIGHT[t.nice]!, null, null, null],
      ),
      foot: null,
    },
    summary: done ? { key: 'cfs.summary', vars: { e: WINDOW, ...shareVars(stage.p) } } : null,
    done,
  };
}

export const cfsDef: PlanTopicDef<Params> = {
  lesson,
  experiment,
  frame,
  levers: [
    { key: 'nice', options: NICES },
    { key: 'yeni', options: STARTS },
  ],
  cell: (p) => ({ key: 'pay', vars: shareVars(p) }),
};
