import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// CPU planlama ünitesinin ortak benzetimi. Hazır kuyruğundaki işlerden hangisinin işlemciye çıkacağını bir planlama
// yöntemi seçer. Zaman 1 ms'lik adımlarla ilerler. Her adımın başında sırasıyla:
//   1. o anda gelen işler hazır kuyruğunun sonuna girer,
//   2. çok düzeyli kuyrukta yükseltme zamanıysa herkes en üst kuyruğa çıkar,
//   3. yöntem çalışan işi kesmeye karar verirse iş kendi kuyruğunun sonuna döner,
//   4. işlemci boşsa yöntem kuyruktan bir iş seçer; başka bir işe geçmek bağlam değiştirme süresi kadar sürer,
//   5. seçilen iş bir adım çalışır.
// Kesilen iş, aynı anda gelen işlerin arkasına girer; ders kitaplarındaki round robin örnekleri de böyle sayar.
//
// Ölçütler: dönüş süresi bitiş eksi geliş, bekleme süresi dönüş eksi çalışma süresi, yanıt süresi ilk kez işlemciye
// çıkış eksi geliştir. İşlemci kullanımı çalışılan adımların toplam süreye oranıdır.

export interface Job {
  readonly name: string;
  readonly arrive: number;
  readonly burst: number;
  // Öncelikli planlamada küçük sayı yüksek önceliktir.
  readonly prio?: number;
  // Çok düzeyli kuyrukta işin sabit kuyruğu; 0 en üsttür.
  readonly level?: number;
}

export type Policy =
  | { readonly kind: 'fcfs' }
  | { readonly kind: 'sjf' }
  | { readonly kind: 'srtf' }
  | { readonly kind: 'rr'; readonly quantum: number }
  // aging: kuyrukta bu kadar adım bekleyen işin önceliği bir artar; 0 yaşlanma yok demektir.
  | { readonly kind: 'prio'; readonly preempt: boolean; readonly aging: number }
  // Sabit çok düzeyli kuyruk: iş hep kendi kuyruğundadır, üst kuyrukta iş varsa alttaki çalışamaz.
  | { readonly kind: 'mlq'; readonly quanta: readonly number[] }
  // Geri beslemeli çok düzeyli kuyruk: her iş en üstte başlar, dilimini dolduran bir alta iner. boost: her bu kadar
  // adımda herkes en üste çıkar; 0 yükseltme yok demektir.
  | { readonly kind: 'mlfq'; readonly quanta: readonly number[]; readonly boost: number };

export type CellKind = 'is' | 'gecis' | 'bos';
export interface Cell {
  readonly kind: CellKind;
  // Çalışan ya da bağlam değiştirmeyle işlemciye alınan iş.
  readonly job: number | null;
}
export type EvKind = 'gelis' | 'basla' | 'devam' | 'kesme' | 'bitis' | 'dusme' | 'yukselme' | 'yaslanma' | 'gecis';
export interface Ev {
  readonly t: number;
  readonly kind: EvKind;
  readonly job: number;
  // Yaslanmada yeni öncelik, düşmede yeni kuyruk.
  readonly value?: number;
}
export interface Snap {
  // Kuyruklar: tek kuyruklu yöntemlerde tek satır. Her satırda işler sırasıyla.
  readonly queues: readonly (readonly number[])[];
  readonly run: number | null;
  readonly switching: number | null;
  readonly left: readonly number[];
  readonly prio: readonly number[];
  readonly level: readonly number[];
  // Çalışan işin bu dilimde kullandığı adım.
  readonly used: number;
}
export interface Schedule {
  readonly jobs: readonly Job[];
  readonly cells: readonly Cell[];
  // snaps[k]: k adım sonraki durum; snaps[0] başlangıçtır.
  readonly snaps: readonly Snap[];
  readonly events: readonly Ev[];
  readonly finish: readonly number[];
  readonly first: readonly number[];
  readonly switches: number;
  readonly end: number;
}

export const levelsOf = (policy: Policy) => (policy.kind === 'mlq' || policy.kind === 'mlfq' ? policy.quanta.length : 1);
export const quantumOf = (policy: Policy, level: number): number | null =>
  policy.kind === 'rr' ? policy.quantum : policy.kind === 'mlq' || policy.kind === 'mlfq' ? (policy.quanta[level] ?? null) : null;

const LIMIT = 200;

export function schedule(jobs: readonly Job[], policy: Policy, switchCost = 0): Schedule {
  const levels = levelsOf(policy);
  const queues: number[][] = Array.from({ length: levels }, () => []);
  const left = jobs.map((j) => j.burst);
  const prio = jobs.map((j) => j.prio ?? 0);
  const level = jobs.map((j) => (policy.kind === 'mlq' ? (j.level ?? 0) : 0));
  const waited = jobs.map(() => 0);
  const finish = jobs.map(() => -1);
  const first = jobs.map(() => -1);
  const cells: Cell[] = [];
  const events: Ev[] = [];
  let run: number | null = null;
  let switching: number | null = null;
  let switchLeft = 0;
  let last: number | null = null;
  let used = 0;
  let switches = 0;
  const snap = (): Snap => ({
    queues: queues.map((q) => [...q]),
    run,
    switching,
    left: [...left],
    prio: [...prio],
    level: [...level],
    used,
  });
  const snaps: Snap[] = [];
  const enqueue = (j: number) => queues[level[j]!]!.push(j);
  const higherReady = (l: number) => queues.slice(0, l).some((q) => q.length > 0);
  const best = (q: readonly number[], key: (j: number) => number) => q.reduce((b, j) => (key(j) < key(b) ? j : b), q[0]!);
  const pick = (): number | null => {
    const l = queues.findIndex((q) => q.length > 0);
    if (l < 0) return null;
    const q = queues[l]!;
    let j = q[0]!;
    if (policy.kind === 'sjf') j = best(q, (x) => jobs[x]!.burst);
    else if (policy.kind === 'srtf') j = best(q, (x) => left[x]!);
    else if (policy.kind === 'prio') j = best(q, (x) => prio[x]!);
    q.splice(q.indexOf(j), 1);
    return j;
  };
  const shouldPreempt = (j: number): boolean => {
    const quantum = quantumOf(policy, level[j]!);
    if (quantum !== null && used >= quantum) return true;
    if (policy.kind === 'srtf') return queues[0]!.some((x) => left[x]! < left[j]!);
    if (policy.kind === 'prio' && policy.preempt) return queues[0]!.some((x) => prio[x]! < prio[j]!);
    if (policy.kind === 'mlq' || policy.kind === 'mlfq') return higherReady(level[j]!);
    return false;
  };

  for (let t = 0; t < LIMIT; t++) {
    jobs.forEach((j, i) => {
      if (j.arrive === t) {
        enqueue(i);
        events.push({ t, kind: 'gelis', job: i });
      }
    });
    if (t === 0) snaps.push(snap());
    if (finish.every((f) => f >= 0)) break;
    if (policy.kind === 'mlfq' && policy.boost > 0 && t > 0 && t % policy.boost === 0) {
      const all = queues.flat();
      queues.forEach((q) => q.splice(0));
      queues[0]!.push(...all);
      for (const j of [...all, ...(run !== null ? [run] : []), ...(switching !== null ? [switching] : [])]) {
        if (level[j] !== 0) events.push({ t, kind: 'yukselme', job: j });
        level[j] = 0;
      }
      if (run !== null) used = 0;
    }
    // Dilimi dolan işin önünde ya da yanında bekleyen yoksa kesme olmaz, yeni dilim başlar. Geri beslemeli kuyrukta
    // en alt düzey dışında dilim dolunca iş yine iner.
    if (run !== null && (policy.kind !== 'mlfq' || level[run] === levels - 1)) {
      const quantum = quantumOf(policy, level[run]!);
      if (quantum !== null && used >= quantum && !queues.slice(0, level[run]! + 1).some((q) => q.length > 0)) used = 0;
    }
    if (run !== null && shouldPreempt(run)) {
      const quantum = quantumOf(policy, level[run]!);
      if (policy.kind === 'mlfq' && quantum !== null && used >= quantum && level[run]! < levels - 1) {
        level[run] = level[run]! + 1;
        events.push({ t, kind: 'dusme', job: run, value: level[run] });
      } else events.push({ t, kind: 'kesme', job: run });
      enqueue(run);
      run = null;
      used = 0;
    }
    if (run === null && switching === null) {
      const j = pick();
      if (j !== null) {
        if (switchCost > 0 && last !== null && j !== last) {
          switching = j;
          switchLeft = switchCost;
          switches++;
          events.push({ t, kind: 'gecis', job: j });
        } else {
          if (last !== null && j !== last) switches++;
          run = j;
          events.push({ t, kind: first[j]! < 0 ? 'basla' : 'devam', job: j });
        }
      }
    }
    if (switching !== null) {
      cells.push({ kind: 'gecis', job: switching });
      switchLeft--;
      if (switchLeft === 0) {
        run = switching;
        switching = null;
        last = run;
        events.push({ t: t + 1, kind: first[run]! < 0 ? 'basla' : 'devam', job: run });
      }
    } else if (run !== null) {
      const j: number = run;
      cells.push({ kind: 'is', job: j });
      if (first[j]! < 0) first[j] = t;
      left[j] = left[j]! - 1;
      used++;
      last = j;
      if (left[j] === 0) {
        finish[j] = t + 1;
        events.push({ t: t + 1, kind: 'bitis', job: j });
        run = null;
        used = 0;
      }
    } else cells.push({ kind: 'bos', job: null });
    // Kuyrukta bekleyenler yaşlanır.
    for (const q of queues)
      for (const j of q) {
        waited[j] = waited[j]! + 1;
        if (policy.kind === 'prio' && policy.aging > 0 && waited[j]! % policy.aging === 0 && prio[j]! > 0) {
          prio[j] = prio[j]! - 1;
          events.push({ t: t + 1, kind: 'yaslanma', job: j, value: prio[j] });
        }
      }
    snaps.push(snap());
  }
  if (finish.some((f) => f < 0)) throw new Error('planlama bitmedi');
  return { jobs, cells, snaps, events, finish, first, switches, end: cells.length };
}

export interface Metric {
  readonly turnaround: number;
  readonly waiting: number;
  readonly response: number;
}
export const metrics = (s: Schedule): Metric[] =>
  s.jobs.map((j, i) => ({ turnaround: s.finish[i]! - j.arrive, waiting: s.finish[i]! - j.arrive - j.burst, response: s.first[i]! - j.arrive }));
export const average = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export const busy = (s: Schedule) => s.cells.filter((c) => c.kind === 'is').length;
// Sayılar Türkçede virgülle, İngilizcede noktayla yazılır; en çok iki basamak.
export const decimal = (x: number, lang: 'tr' | 'en') => {
  const s = `${Math.round(x * 100) / 100}`;
  return lang === 'tr' ? s.replace('.', ',') : s;
};
export const percent = (x: number) => Math.round(x * 100);

// Ders ve deney aşamaları; bütün konular aynı biçimi kullanır.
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
export interface PlanLab<P> {
  readonly p: P;
  readonly stages: readonly Stage<P>[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function buildLab<P>(p: P, prefix: string, text: (stage: Stage<P>) => LabText): PlanLab<P> {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(text) };
}

// Tablo hücresi: sayı, yazı ya da henüz bilinmeyen değer için null.
export type Value = number | string | null;

// Sahnenin çizdiği her şey; konunun benzetiminden kurulur. Yazılar anahtar ve değişkenlerle gelir, dili sahne seçer.
export interface Said {
  readonly key: string;
  readonly vars?: Readonly<Record<string, string | number>>;
}
export interface PlanFrame {
  readonly jobs: readonly string[];
  // Çizelgenin ölçeği; konudaki en uzun çalışma.
  readonly span: number;
  readonly arrivals: readonly number[];
  readonly cells: readonly Cell[];
  // waits[k][i]: k. adımda i. iş kuyrukta bekliyor mu.
  readonly waits: readonly (readonly boolean[])[];
  // Kuyruk satırları: ad anahtarı ve işler, her işin yanında kısa bir not.
  readonly queues: readonly { readonly label: Said; readonly items: readonly { readonly job: number; readonly note: Said | null }[] }[];
  readonly cpu: { readonly job: number | null; readonly switching: boolean; readonly notes: readonly Said[] };
  readonly time: number;
  readonly event: Said | null;
  // Tablo: sütun anahtarları ve her işin değerleri; foot ortalama satırıdır.
  readonly table: { readonly cols: readonly string[]; readonly rows: readonly (readonly Value[])[]; readonly foot: readonly Value[] | null };
  readonly summary: Said | null;
  readonly done: boolean;
}

export type Box = readonly [number, number, number, number];
export interface PlanLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte solda hazır kuyruğu, sağda işlemci; ortada çizelge; altta tablo.
  readonly queue: Box;
  readonly cpu: Box;
  readonly gantt: Box;
  readonly table: Box;
  readonly label: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const PLAN_WIDE: PlanLayout = {
  width: 600,
  height: 400,
  font: 13,
  queue: [14, 392, 14, 118],
  cpu: [404, 586, 14, 118],
  gantt: [14, 586, 128, 252],
  table: [14, 586, 262, 374],
  label: 34,
  lineH: 16,
  pad: 10,
  footY: 392,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const PLAN_NARROW: PlanLayout = {
  width: 400,
  height: 290,
  font: 11,
  queue: [4, 262, 8, 82],
  cpu: [268, 396, 8, 82],
  gantt: [4, 396, 88, 180],
  table: [4, 396, 186, 278],
  label: 24,
  lineH: 12.5,
  pad: 6,
  footY: 288,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
// Çizelge: üstte durum satırı, sonra her iş için bir satır ve işlemci satırı, en altta zaman ekseni.
export const ganttRows = (jobs: number) => jobs + 1;
export const ganttTop = (v: PlanLayout) => v.gantt[2] + v.pad + v.font + 4;
export const ganttAxis = (v: PlanLayout) => v.gantt[3] - v.pad - 2;
export const ganttRowH = (v: PlanLayout, jobs: number) => (ganttAxis(v) - (v.font - 2) - 4 - ganttTop(v)) / ganttRows(jobs);
export const ganttCellW = (v: PlanLayout, span: number) => (v.gantt[1] - v.gantt[0] - 2 * v.pad - v.label) / span;
export const tableRowY = (v: PlanLayout, k: number) => v.table[2] + v.pad + v.font - 1 + k * v.lineH;

// Bir anın sahne verisi: k adım çalışmış planın durumu. Konular sütunları, kuyruk satırlarının adlarını ve notları seçer.
export type Col = 'gelis' | 'sure' | 'oncelik' | 'duzey' | 'bitis' | 'donus' | 'bekleme' | 'yanit';
export interface FrameOpts {
  readonly span: number;
  readonly cols: readonly Col[];
  readonly rows?: readonly Said[];
  readonly note?: (job: number, snap: Snap) => Said | null;
  readonly cpuNotes?: (job: number, snap: Snap) => readonly Said[];
}
// Aynı anda birden çok olay olursa sahnede en önemlisi yazılır.
const EVENT_RANK: Readonly<Record<EvKind, number>> = { bitis: 0, dusme: 1, kesme: 2, yukselme: 3, yaslanma: 4, gecis: 5, basla: 6, devam: 7, gelis: 8 };
export function lastEvent(s: Schedule, k: number): Ev | null {
  if (k === 0) return null;
  const at = s.events.filter((e) => (e.t === k - 1 && e.kind !== 'bitis' && e.kind !== 'yaslanma') || (e.t === k && (e.kind === 'bitis' || e.kind === 'yaslanma')));
  return at.reduce<Ev | null>((b, e) => (b === null || EVENT_RANK[e.kind] < EVENT_RANK[b.kind] ? e : b), null);
}
export const eventSaid = (s: Schedule, e: Ev): Said => ({ key: `events.${e.kind}`, vars: { j: s.jobs[e.job]!.name, v: e.value ?? '' } });

export function standardFrame(s: Schedule, k: number, show: Show, o: FrameOpts): PlanFrame {
  const snap = s.snaps[k]!;
  const done = show === 'calisma' && k === s.cells.length;
  const m = metrics(s);
  const finished = (i: number) => s.finish[i]! <= k && show === 'calisma';
  const value = (c: Col, i: number): Value => {
    const j = s.jobs[i]!;
    if (c === 'gelis') return j.arrive;
    if (c === 'sure') return j.burst;
    if (c === 'oncelik') return snap.prio[i]!;
    if (c === 'duzey') return snap.level[i]!;
    if (!finished(i)) return null;
    if (c === 'bitis') return s.finish[i]!;
    if (c === 'donus') return m[i]!.turnaround;
    if (c === 'bekleme') return m[i]!.waiting;
    return m[i]!.response;
  };
  const avgOf = (c: Col): Value => (c === 'donus' ? average(m.map((x) => x.turnaround)) : c === 'bekleme' ? average(m.map((x) => x.waiting)) : c === 'yanit' ? average(m.map((x) => x.response)) : null);
  const note = o.note ?? ((i: number, x: Snap) => ({ key: 'notes.ms', vars: { n: x.left[i]! } }));
  const rows = o.rows ?? [{ key: 'rows.hazir' }];
  const cpuJob = snap.run ?? snap.switching;
  const ev = lastEvent(s, k);
  return {
    jobs: s.jobs.map((j) => j.name),
    span: o.span,
    arrivals: s.jobs.map((j) => j.arrive),
    cells: s.cells.slice(0, k),
    waits: s.cells.slice(0, k).map((c, t) => s.jobs.map((_, i) => s.snaps[t + 1]!.queues.some((q) => q.includes(i)) || (c.kind === 'gecis' && c.job === i))),
    queues: snap.queues.map((q, l) => ({ label: rows[l] ?? rows[0]!, items: q.map((job) => ({ job, note: note(job, snap) })) })),
    cpu: { job: cpuJob, switching: snap.switching !== null, notes: cpuJob !== null && snap.run !== null && o.cpuNotes ? o.cpuNotes(cpuJob, snap) : [] },
    time: k,
    event: ev ? eventSaid(s, ev) : null,
    table: { cols: o.cols, rows: s.jobs.map((_, i) => o.cols.map((c) => value(c, i))), foot: done ? o.cols.map(avgOf) : null },
    summary: done ? { key: 'summary', vars: { e: s.end, u: percent(busy(s) / s.end), s: s.switches } } : null,
    done,
  };
}

// Bir planlama konusunun oynatıcıya verdiği her şey. İlk kol sonuç tablosunun satırları, ikincisi sütunlarıdır.
export type ParamValue = string | number;
export interface Lever<P> {
  readonly key: keyof P & string;
  readonly options: readonly ParamValue[];
}
export interface PlanTopicDef<P> {
  readonly lesson: () => { readonly stages: readonly Stage<P>[]; readonly timeline: Timeline };
  readonly experiment: (p: P, prefix: string) => PlanLab<P>;
  readonly frame: (stage: Stage<P>, q: number) => PlanFrame;
  readonly levers: readonly [Lever<P>, Lever<P>];
  // Sonuç tablosunun hücresi; anahtar konunun controls.cells yazılarındandır.
  readonly cell: (p: P) => Said;
}
// Konunun metinleri: oynatıcının kullandığı kısım.
export interface PlanTopicTexts {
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

// Hazır kuyruğu kutusunun ölçüleri. Birden çok kuyruk varsa her satırın solunda adı yazar; işler o addan sonra başlar.
export const QUEUE_SLOTS = 4;
export function queueGeometry(v: PlanLayout, rowLabels: readonly string[]) {
  const Q = v.queue;
  const fs = v.font;
  const x = Q[0] + v.pad;
  const rowsTop = Q[2] + v.pad + fs + 6;
  const rowH = (Q[3] - v.pad - rowsTop) / Math.max(1, rowLabels.length);
  const labelW = rowLabels.length > 1 ? Math.max(...rowLabels.map((l) => textWidth(l, fs - 2))) + 8 : 0;
  const chipsX = x + labelW;
  const gap = 5;
  const narrow = v.width < 500;
  const chipW = Math.min(narrow ? 62 : 84, (Q[1] - v.pad - chipsX - (QUEUE_SLOTS - 1) * gap) / QUEUE_SLOTS);
  const chipH = Math.min(rowH - 5, narrow ? 22 : 30);
  return { x, rowsTop, rowH, labelW, chipsX, gap, chipW, chipH };
}
// İşlemci kutusunun ölçüleri; notlar kutunun altına satır satır yazılır.
export function cpuGeometry(v: PlanLayout) {
  const C = v.cpu;
  const fs = v.font;
  const x = C[0] + v.pad;
  const w = C[1] - C[0] - 2 * v.pad;
  const top = C[2] + v.pad + fs + 6;
  const h = v.width < 500 ? 22 : 30;
  const noteY = (k: number) => top + h + (fs - 2) + 4 + k * (fs + 1);
  return { x, w, top, h, noteY };
}
// Ölçüt tablosunun sütunları: solda iş adı, sonra eşit genişlikte sütunlar, sayılar sağa yaslı.
export function tableGeometry(v: PlanLayout, cols: number) {
  const T = v.table;
  const nameW = v.width < 500 ? 20 : 40;
  const colW = (T[1] - T[0] - 2 * v.pad - nameW) / cols;
  const colX = (k: number) => T[0] + v.pad + nameW + (k + 1) * colW - 4;
  return { nameW, colW, colX };
}
