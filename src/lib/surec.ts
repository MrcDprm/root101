import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Süreç ve süreç durumları. Bir süreç beş durumdan birindedir: yeni, hazır, çalışıyor, bekliyor ve bitti. Çekirdek
// yeni süreci kabul edip hazır kuyruğuna koyar; boş bir çekirdek kuyruğun başındakini seçer. Çalışan süreç zaman
// dilimini doldurursa kuyruğun sonuna döner, diskten okumak gibi bir G/Ç isteği yaparsa bekler, işi bitince çıkar.
// Bekleyen sürecin G/Ç'si bitince süreç yeniden hazır olur.
//
// Benzetimde üç süreç vardır. Zaman 10 ms'lik dilimlerle ilerler; zaman dilimi 20 ms'dir. A iki dilim hesap yapar,
// diskten okur ve iki dilim daha hesap yapar; disk yoksa dört dilim hesap yapar. B üç, C iki dilim hesap yapar.

export const PROCS = ['A', 'B', 'C'] as const;
export type Proc = (typeof PROCS)[number];
export const DISKS = ['yok', 'kisa', 'uzun'] as const;
export type Disk = (typeof DISKS)[number];
export const DISK_TICKS: Readonly<Record<Disk, number>> = { yok: 0, kisa: 2, uzun: 6 };
export const CORES = [1, 2] as const;
export type Cores = (typeof CORES)[number];
export const TICK_MS = 10;
export const QUANTUM = 2;
export const ms = (ticks: number) => ticks * TICK_MS;
// Grafiğin ölçeği her ayarda aynıdır; en uzun çalışma 10 dilim sürer.
export const MAX_TICKS = 10;

export const STATES = ['yeni', 'hazir', 'calisiyor', 'bekliyor', 'bitti'] as const;
export type State = (typeof STATES)[number];
export const MOVES = ['kabul', 'secildi', 'sure', 'gc', 'uyandi', 'cikis'] as const;
export type MoveKind = (typeof MOVES)[number];
// Her geçişin hangi durumdan hangisine olduğu.
export const EDGE: Readonly<Record<MoveKind, readonly [State, State]>> = {
  kabul: ['yeni', 'hazir'],
  secildi: ['hazir', 'calisiyor'],
  sure: ['calisiyor', 'hazir'],
  gc: ['calisiyor', 'bekliyor'],
  uyandi: ['bekliyor', 'hazir'],
  cikis: ['calisiyor', 'bitti'],
};

export interface Params {
  readonly disk: Disk;
  readonly cores: Cores;
}
export const ALL_PARAMS: readonly Params[] = CORES.flatMap((cores) => DISKS.map((disk) => ({ disk, cores })));

// Sürecin hesap dilimleri; aralarında disk okuması vardır.
export const bursts = (p: Params, x: Proc): readonly number[] => (x === 'A' ? (p.disk === 'yok' ? [4] : [2, 2]) : x === 'B' ? [3] : [2]);

export interface Move {
  readonly at: number;
  readonly proc: Proc;
  readonly kind: MoveKind;
}
export interface Run {
  // ticks[k][i]: k. dilimde i. sürecin durumu.
  readonly ticks: readonly (readonly State[])[];
  readonly total: number;
  readonly finish: Readonly<Record<Proc, number>>;
  // Hazır kuyruğunda geçen dilim sayısı.
  readonly ready: Readonly<Record<Proc, number>>;
  // Boş geçen çekirdek dilimleri.
  readonly idle: number;
  readonly moves: readonly Move[];
}

export function simulate(p: Params): Run {
  const io = DISK_TICKS[p.disk];
  const s = Object.fromEntries(PROCS.map((x) => [x, { k: 0, rem: bursts(p, x)[0]!, until: -1, slice: 0, state: 'hazir' as State }])) as Record<
    Proc,
    { k: number; rem: number; until: number; slice: number; state: State }
  >;
  const moves: Move[] = PROCS.map((proc) => ({ at: 0, proc, kind: 'kabul' as const }));
  const queue: Proc[] = [...PROCS];
  const cores: (Proc | null)[] = Array.from({ length: p.cores }, () => null);
  const finish = {} as Record<Proc, number>;
  const ready = { A: 0, B: 0, C: 0 } as Record<Proc, number>;
  const ticks: State[][] = [];
  let idle = 0;
  const dispatch = (t: number) => {
    for (let c = 0; c < cores.length; c++) {
      if (cores[c] !== null || queue.length === 0) continue;
      const x = queue.shift()!;
      cores[c] = x;
      s[x].state = 'calisiyor';
      s[x].slice = 0;
      moves.push({ at: t, proc: x, kind: 'secildi' });
    }
  };
  dispatch(0);
  let t = 0;
  while (PROCS.some((x) => s[x].state !== 'bitti')) {
    ticks.push(PROCS.map((x) => s[x].state));
    for (const x of PROCS) if (s[x].state === 'hazir') ready[x]++;
    for (const x of cores) {
      if (x === null) idle++;
      else {
        s[x].rem--;
        s[x].slice++;
      }
    }
    t++;
    // Dilim sınırında önce G/Ç'si biten süreçler kuyruğa girer, sonra çalışanlar sırayla bakılır.
    for (const x of PROCS)
      if (s[x].state === 'bekliyor' && s[x].until === t) {
        s[x].state = 'hazir';
        queue.push(x);
        moves.push({ at: t, proc: x, kind: 'uyandi' });
      }
    for (let c = 0; c < cores.length; c++) {
      const x = cores[c];
      if (x === null || s[x].rem > 0) continue;
      const r = s[x];
      const list = bursts(p, x);
      cores[c] = null;
      if (r.k + 1 < list.length) {
        r.k++;
        r.rem = list[r.k]!;
        r.state = 'bekliyor';
        r.until = t + io;
        moves.push({ at: t, proc: x, kind: 'gc' });
      } else {
        r.state = 'bitti';
        finish[x] = t;
        moves.push({ at: t, proc: x, kind: 'cikis' });
      }
    }
    // Dilimi dolan süreç yalnız boş çekirdeğe sığmayan bir hazır süreç varsa kuyruğa döner; yoksa yeni dilime başlar.
    let preempt = queue.length - cores.filter((x) => x === null).length;
    for (let c = 0; c < cores.length; c++) {
      const x = cores[c];
      if (x === null || s[x].slice < QUANTUM) continue;
      const r = s[x];
      if (preempt > 0) {
        preempt--;
        cores[c] = null;
        r.state = 'hazir';
        queue.push(x);
        moves.push({ at: t, proc: x, kind: 'sure' });
      } else r.slice = 0;
    }
    dispatch(t);
  }
  return { ticks, total: t, finish, ready, idle, moves };
}

export type Show = 'yeni' | 'calisma';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
  // Adımın oynattığı zaman aralığı, dilim cinsinden.
  readonly from: number;
  readonly to: number;
}
const LESSON_P: Params = { disk: 'kisa', cores: 1 };
const run = (id: string, from: number, to: number, p = LESSON_P): Stage => ({ id, show: 'calisma', p, from, to });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'yeni', p: LESSON_P, from: 0, to: 0 },
  run('kabul', 0, 1),
  run('gc', 1, 2),
  run('sure', 2, 4),
  run('bitis', 4, simulate(LESSON_P).total),
  run('iki-cekirdek', 0, simulate({ disk: 'kisa', cores: 2 }).total, { disk: 'kisa', cores: 2 }),
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'yeni', p, from: 0, to: 0 },
  run('olay', 0, simulate(p).total, p),
];

export const STEP_MS = 6000;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.12;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly fade: number;
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  if (step === 0) return { step, stage, fade: 1, q: 1 };
  return { step, stage, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (0.95 - FADE)) };
}

// Sahne o anda neyi gösterir: süreçlerin durumu, grafiğin dolan kısmı ve son dilim sınırındaki geçişler.
export const LIT = 0.7;
export function visible(stage: Stage, q: number) {
  const r = simulate(stage.p);
  if (stage.show === 'yeni') return { run: r, t: 0, states: PROCS.map(() => 'yeni' as State), moves: [] as Move[], started: false, done: false };
  const t = stage.from + (stage.to - stage.from) * q;
  const k = Math.floor(t + 1e-9);
  const states = k >= r.total ? PROCS.map(() => 'bitti' as State) : [...r.ticks[k]!];
  // Adımda geçiş olan son sınır. Geçişleri sınırdan sonra kısa bir süre yanar; adımın içinde ondan sonra geçiş yoksa
  // adım bitene kadar yanık kalır, böylece her adım kendi olaylarıyla biter.
  const marks = r.moves.map((m) => m.at).filter((at) => at >= stage.from && at <= k);
  const b = marks.length > 0 ? Math.max(...marks) : null;
  const later = b !== null && r.moves.some((m) => m.at > b && m.at <= Math.floor(stage.to + 1e-9));
  const moves = b === null || (later && t - b >= LIT) ? [] : r.moves.filter((m) => m.at === b);
  return { run: r, t, states, moves, started: true, done: k >= r.total };
}

export type Box = readonly [number, number, number, number];
export interface SurecLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte durum şeması, altta zaman çizelgesi.
  readonly diagram: Box;
  readonly boxes: Readonly<Record<State, Box>>;
  readonly statusY: number;
  readonly chart: Box;
  readonly label: number;
  readonly chip: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const SUREC_WIDE: SurecLayout = {
  width: 600,
  height: 400,
  font: 13,
  diagram: [14, 586, 14, 206],
  boxes: {
    yeni: [24, 114, 36, 98],
    hazir: [170, 280, 36, 98],
    calisiyor: [336, 446, 36, 98],
    bitti: [486, 576, 36, 98],
    bekliyor: [253, 363, 126, 182],
  },
  statusY: 199,
  chart: [14, 586, 216, 374],
  label: 30,
  chip: 9,
  lineH: 24,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const SUREC_NARROW: SurecLayout = {
  width: 400,
  height: 290,
  font: 11,
  diagram: [8, 392, 8, 152],
  boxes: {
    yeni: [14, 84, 26, 70],
    hazir: [112, 182, 26, 70],
    calisiyor: [222, 292, 26, 70],
    bitti: [320, 390, 26, 70],
    bekliyor: [167, 237, 90, 130],
  },
  statusY: 147,
  chart: [8, 392, 158, 274],
  label: 24,
  chip: 7,
  lineH: 18,
  pad: 8,
  footY: 286,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: SurecLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Grafikte k. dilimin hücresi.
export const cellX = (v: SurecLayout, k: number): readonly [number, number] => {
  const x0 = v.chart[0] + v.pad + v.label;
  const w = (v.chart[1] - v.pad - x0) / MAX_TICKS;
  return [x0 + k * w, x0 + (k + 1) * w];
};
// Durum kutusundaki i. sürecin pulu.
export const chipAt = (v: SurecLayout, b: Box, i: number) => ({
  x: (b[0] + b[1]) / 2 + (i - 1) * (v.chip * 2 + 6),
  y: b[2] + (b[3] - b[2]) * 0.66,
});

// Deneyin adım metni; anahtarlar src/i18n/surec-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const p = stage.p;
  const d = ms(DISK_TICKS[p.disk]);
  if (stage.show === 'yeni')
    return { title: part('b-hazir'), body: [part('hazir', { q: ms(QUANTUM) }), part(p.disk === 'yok' ? 'hazir-disk-yok' : 'hazir-disk', { d, a1: ms(bursts(p, 'A')[0]!), a2: ms(bursts(p, 'A')[1] ?? 0), b: ms(bursts(p, 'B')[0]!), c: ms(bursts(p, 'C')[0]!) }), part(`hazir-cekirdek-${p.cores}`)] };
  const r = simulate(p);
  const f = r.finish;
  const body = [
    part('bitis', { a: ms(f.A), b: ms(f.B), c: ms(f.C), t: ms(r.total) }),
    part('bekleme', { a: ms(r.ready.A), b: ms(r.ready.B), c: ms(r.ready.C) }),
  ];
  if (p.disk !== 'yok') body.push(part('disk', { d }));
  body.push(r.idle > 0 ? part('bos', { i: ms(r.idle) }) : part('bos-yok'));
  return { title: part('b-calisma'), body };
}

export interface SurecLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): SurecLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
