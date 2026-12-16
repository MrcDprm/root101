import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// fork ve exec. Unix'te yeni bir program iki adımda çalışır. fork çağıran sürecin bir kopyasını, çocuğu oluşturur; çocuğa
// 0, ebeveyne çocuğun PID'i döner. Sayfalar hemen kopyalanmaz: ikisi de aynı sayfaları salt okunur paylaşır ve biri bir
// sayfaya yazınca yalnız o sayfa kopyalanır. Buna yazınca kopyala, copy-on-write denir. exec çocuğun kodunu, verisini ve
// yığınını yeni programınkiyle değiştirir; PID aynı kalır. Çocuk exit ile çıkınca belleği geri alınır ama çıkış kodu
// okunana kadar kaydı zombi olarak kalır. Ebeveyn wait ile çıkış kodunu alınca kayıt silinir.
//
// Benzetimde kabuk bash, PID 100, kullanıcının yazdığı ls komutunu çalıştırır. Çocuk fork'tan dönerken yığına yazar, bu
// yüzden ilk kopyalanan sayfa yığındır. exec çağırmazsa bir süre sonra veri sayfasına da yazar.

export const EXECS = ['var', 'yok'] as const;
export type Exec = (typeof EXECS)[number];
export const WAITS = ['var', 'yok'] as const;
export type Wait = (typeof WAITS)[number];
export const PARENT = { pid: 100, ppid: 1, program: 'bash' } as const;
export const CHILD = { pid: 101, ppid: 100 } as const;
export const EXIT_CODE = 0;

// Fiziksel bellekteki sayfalar; sahnede sabit yerlerde durur.
export const PAGES = ['bash-kod', 'bash-veri', 'bash-yigin', 'kopya-veri', 'kopya-yigin', 'ls-kod', 'ls-veri', 'ls-yigin'] as const;
export type Page = (typeof PAGES)[number];
export type Owner = 'ebeveyn' | 'cocuk' | 'ortak';
export const pageProgram = (pg: Page) => pg.split('-')[0] as 'bash' | 'kopya' | 'ls';
export const pagePart = (pg: Page) => pg.split('-')[1] as 'kod' | 'veri' | 'yigin';

export interface Params {
  readonly exec: Exec;
  readonly wait: Wait;
}
export const ALL_PARAMS: readonly Params[] = EXECS.flatMap((exec) => WAITS.map((wait) => ({ exec, wait })));
// exec'ten önce yığın kopyalanır; exec yoksa veri sayfası da kopyalanır.
export const copiedPages = (p: Params) => (p.exec === 'var' ? 1 : 2);
export const zombieStays = (p: Params) => p.wait === 'yok';

// Beş evre; ilerleyiş 0 ile 5 arasıdır: fork, exec ya da yazma, çalışma, çıkış ve toplama.
export const PHASES = ['fork', 'exec', 'calisma', 'cikis', 'topla'] as const;
export type Show = 'hazir' | 'olay';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
  readonly from: number;
  readonly to: number;
}
const LESSON_P: Params = { exec: 'var', wait: 'var' };
const phase = (id: string, k: number): Stage => ({ id, show: 'olay', p: LESSON_P, from: k, to: k + 1 });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: LESSON_P, from: 0, to: 0 },
  phase('fork', 0),
  phase('exec', 1),
  phase('bekle', 2),
  phase('cikis', 3),
  phase('topla', 4),
  { id: 'zombi', show: 'olay', p: { exec: 'var', wait: 'yok' }, from: 0, to: 5 },
  { id: 'kopya', show: 'olay', p: { exec: 'yok', wait: 'var' }, from: 0, to: 5 },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p, from: 0, to: 0 },
  { id: 'olay', show: 'olay', p, from: 0, to: 5 },
];

export const STEP_MS = 5000;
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

export type ProcState = 'calisiyor' | 'bekliyor' | 'zombi' | 'yok';
// Evrelerin içindeki anlar.
export const AT = { fork: 0.5, stack: 0.8, exec: 1.5, wait: 2.3, exit: 3.5, wake: 3.8, reap: 4.5 } as const;

// Sahne o anda neyi gösterir: iki sürecin kaydı ve fiziksel bellekteki sayfaların sahibi.
export function visible(stage: Stage, q: number) {
  const olay = stage.show === 'olay';
  const pos = olay ? stage.from + (stage.to - stage.from) * q : 0;
  const p = stage.p;
  const forked = olay && pos >= AT.fork;
  const execd = forked && p.exec === 'var' && pos >= AT.exec;
  const wrote = forked && p.exec === 'yok' && pos >= AT.exec;
  // Çocuk fork'tan dönerken yığına yazar; exec yığını bırakana kadar kopya onundur.
  const stackCopied = forked && pos >= AT.stack;
  const exited = olay && pos >= AT.exit;
  const reaped = exited && p.wait === 'var' && pos >= AT.reap;
  const waiting = p.wait === 'var' && pos >= AT.wait && pos < AT.wake;
  const child: ProcState = !forked || reaped ? 'yok' : exited ? 'zombi' : 'calisiyor';
  const parent: ProcState = olay && waiting ? 'bekliyor' : 'calisiyor';
  const owners: Partial<Record<Page, Owner>> = {};
  for (const pg of ['bash-kod', 'bash-veri', 'bash-yigin'] as const) owners[pg] = forked && !exited && !execd ? 'ortak' : 'ebeveyn';
  if (stackCopied && !execd && !exited) {
    owners['bash-yigin'] = 'ebeveyn';
    owners['kopya-yigin'] = 'cocuk';
  }
  if (wrote && !exited) {
    owners['bash-veri'] = 'ebeveyn';
    owners['kopya-veri'] = 'cocuk';
  }
  if (execd && !exited) for (const pg of ['ls-kod', 'ls-veri', 'ls-yigin'] as const) owners[pg] = 'cocuk';
  return {
    pos,
    forked,
    child,
    parent,
    childProgram: execd ? 'ls' : 'bash',
    owners,
    exited,
    reaped,
    // Çocuğun çıkış kodu wait ile alındıysa ebeveyn bunu gösterir.
    waitResult: reaped ? CHILD.pid : null,
  };
}

export type Box = readonly [number, number, number, number];
export interface ForkLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte ebeveyn ve çocuk, ortada fiziksel bellek, altta sonuç.
  readonly parent: Box;
  readonly child: Box;
  readonly memory: Box;
  readonly result: Box;
  readonly gap: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const FORK_WIDE: ForkLayout = {
  width: 600,
  height: 400,
  font: 13,
  parent: [14, 290, 14, 140],
  child: [310, 586, 14, 140],
  memory: [14, 586, 152, 300],
  result: [14, 586, 312, 372],
  gap: 8,
  lineH: 24,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const FORK_NARROW: ForkLayout = {
  width: 400,
  height: 290,
  font: 11,
  parent: [8, 196, 8, 100],
  child: [204, 392, 8, 100],
  memory: [8, 392, 108, 206],
  result: [8, 392, 214, 272],
  gap: 4,
  lineH: 18,
  pad: 8,
  footY: 285,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: ForkLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Bellek panelinde k. sayfanın kutusu.
export const pageBox = (v: ForkLayout, k: number): Box => {
  const M = v.memory;
  const x0 = M[0] + v.pad;
  const w = (M[1] - M[0] - 2 * v.pad - v.gap * (PAGES.length - 1)) / PAGES.length;
  const y0 = rowY(v, M, 0) + v.pad;
  return [x0 + k * (w + v.gap), x0 + k * (w + v.gap) + w, y0, M[3] - v.pad];
};

// Deneyin adım metni; anahtarlar src/i18n/forkexec-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { exec, wait } = stage.p;
  const vars = { p: PARENT.pid, c: CHILD.pid, e: EXIT_CODE };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part('hazir', vars), part(`hazir-exec-${exec}`), part(`hazir-wait-${wait}`)] };
  return { title: part('b-olay'), body: [part('fork', vars), part(`exec-${exec}`), part(`wait-${wait}`, vars)] };
}

export interface ForkLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): ForkLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
