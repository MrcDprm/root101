import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Süreç kontrol bloğu ve bağlam değiştirme. Çekirdek her süreç için bir süreç kontrol bloğu, kısaca PCB tutar: kimliği,
// durumu ve süreç çalışmıyorken yazmaçlarının son değerleri oradadır. Çalışan süreç işlemciyi bırakınca çekirdek
// yazmaçları o sürecin PCB'sine kaydeder, sıradaki süreci seçer ve onun PCB'sindeki değerleri yazmaçlara yükler.
// Buna bağlam değiştirme denir. Geçişi ya zamanlayıcı kesmesi başlatır, ya da süreç bir G/Ç isteğiyle kendisi bekler.
//
// Gerçek çekirdekte kullanıcı yazmaçları çekirdeğe girişte çekirdek yığınına kaydedilir ve PCB oraya işaret eder;
// ders bunu tek bir kaydetme olarak gösterir. CR3, x86'da sayfa tablosunun adresini tutan yazmaçtır. Aynı sürecin iki iş
// parçacığı arasında geçişte CR3 değişmez, çünkü adres alanı ortaktır. CR3 gerçekte kaydedilmez: sayfa tablosunun
// adresi sürecin bellek kaydında zaten durur ve yalnız yüklemede yazmaca yazılır. Sahne düzen için onu da öteki
// yazmaçlarla birlikte gösterir.

export const CAUSES = ['sure', 'gc'] as const;
export type Cause = (typeof CAUSES)[number];
export const TARGETS = ['surec', 'parcacik'] as const;
export type Target = (typeof TARGETS)[number];

export const REGS = ['PC', 'SP', 'RAX', 'CR3'] as const;
export type Reg = (typeof REGS)[number];
export interface Task {
  // Sahnedeki kısa ad, süreç numarası ve iş parçacığı numarası.
  readonly name: string;
  readonly pid: number;
  readonly tid: number;
  readonly regs: Readonly<Record<Reg, string>>;
}
const FIRST: Readonly<Record<Target, Task>> = {
  surec: { name: 'P1', pid: 210, tid: 210, regs: { PC: '0x401a2c', SP: '0x7ffd5e40', RAX: '0x3', CR3: '0x1a3000' } },
  parcacik: { name: 'T1', pid: 210, tid: 210, regs: { PC: '0x401a2c', SP: '0x7ffd5e40', RAX: '0x3', CR3: '0x1a3000' } },
};
const SECOND: Readonly<Record<Target, Task>> = {
  surec: { name: 'P2', pid: 344, tid: 344, regs: { PC: '0x4023f0', SP: '0x7ffc1b20', RAX: '0x0', CR3: '0x2b7000' } },
  parcacik: { name: 'T2', pid: 210, tid: 212, regs: { PC: '0x401f88', SP: '0x7f3a2c80', RAX: '0x1', CR3: '0x1a3000' } },
};
export const tasks = (t: Target) => [FIRST[t], SECOND[t]] as const;
export const spaceChanges = (t: Target) => FIRST[t].regs.CR3 !== SECOND[t].regs.CR3;

export interface Params {
  readonly cause: Cause;
  readonly target: Target;
}
export const ALL_PARAMS: readonly Params[] = TARGETS.flatMap((target) => CAUSES.map((cause) => ({ cause, target })));
// Geçişten sonra ilk görevin durumu: dilimi dolan hazır kuyruğuna döner, G/Ç isteyen bekler.
export const afterState = (c: Cause) => (c === 'sure' ? 'hazir' : 'bekliyor');

// Geçişin beş evresi; ilerleyiş 0 ile 5 arasıdır: tetik, kaydetme, seçim, yükleme ve devam.
export const PHASES = ['tetik', 'kaydet', 'sec', 'yukle', 'devam'] as const;
export type Phase = (typeof PHASES)[number];

export type Show = 'hazir' | 'gecis';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
  readonly from: number;
  readonly to: number;
}
const LESSON_P: Params = { cause: 'sure', target: 'surec' };
const phase = (id: string, k: number): Stage => ({ id, show: 'gecis', p: LESSON_P, from: k, to: k + 1 });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: LESSON_P, from: 0, to: 0 },
  phase('tetik', 0),
  phase('kaydet', 1),
  phase('sec', 2),
  phase('yukle', 3),
  phase('devam', 4),
  { id: 'parcacik', show: 'gecis', p: { cause: 'gc', target: 'parcacik' }, from: 0, to: 5 },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p, from: 0, to: 0 },
  { id: 'gecis', show: 'gecis', p, from: 0, to: 5 },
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

export type Mode = 'kullanici' | 'cekirdek';
export type TaskState = 'calisiyor' | 'hazir' | 'bekliyor';
// Sahne o anda neyi gösterir. Kaydetmede yazmaçlar birer birer PCB'ye, yüklemede PCB'den yazmaçlara geçer.
export function visible(stage: Stage, q: number) {
  const gecis = stage.show === 'gecis';
  const pos = gecis ? stage.from + (stage.to - stage.from) * q : 0;
  const n = REGS.length;
  const saved = !gecis || pos < 1 ? 0 : pos < 2 ? Math.min(n, Math.ceil((pos - 1) * n)) : n;
  const loaded = !gecis || pos < 3 ? 0 : pos < 4 ? Math.min(n, Math.ceil((pos - 3) * n)) : n;
  const [a, b] = tasks(stage.p.target);
  // Yazmaçlardaki değerler: yüklenenler ikinci görevden, kalanlar birinciden.
  const regs = Object.fromEntries(REGS.map((r, i) => [r, i < loaded ? b.regs[r] : a.regs[r]])) as Record<Reg, string>;
  const kernel = gecis && pos > 0.35 && pos < 4.65;
  return {
    pos,
    mode: (kernel ? 'cekirdek' : 'kullanici') as Mode,
    saved,
    // Kopyalanan yazmacın sırası; yoksa null.
    copying: gecis && pos >= 1 && pos < 2 ? saved - 1 : gecis && pos >= 3 && pos < 4 ? loaded - 1 : null,
    direction: pos < 2 ? ('kaydet' as const) : ('yukle' as const),
    loaded,
    regs,
    chosen: gecis && pos >= 2.4,
    first: (gecis && pos >= 1.9 ? afterState(stage.p.cause) : 'calisiyor') as TaskState,
    second: (gecis && pos >= 4.65 ? 'calisiyor' : 'hazir') as TaskState,
    running: gecis && pos >= 4.65 ? b.name : gecis && pos > 0.35 ? null : a.name,
    space: gecis && pos >= 3 + (REGS.indexOf('CR3') + 1) / n,
    // Zaman çubuğu: çekirdeğin geçişte harcadığı kısım ve ikinci görevin çalıştığı kısım.
    // Çekirdek kipi 0,35'te başlar, 4,65'te biter; çubuk da bu aralıkta dolar.
    kernelBar: gecis ? clamp01((pos - 0.35) / (4.65 - 0.35)) : 0,
    secondBar: gecis ? clamp01((pos - 4.65) / 0.35 + 1e-9) : 0,
  };
}

export type Box = readonly [number, number, number, number];
export interface BaglamLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Solda ilk görevin PCB'si, ortada işlemci, sağda ikinci görevin PCB'si; altta zaman çubuğu.
  readonly pcb1: Box;
  readonly cpu: Box;
  readonly pcb2: Box;
  readonly bar: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const BAGLAM_WIDE: BaglamLayout = {
  width: 600,
  height: 400,
  font: 13,
  pcb1: [14, 192, 14, 204],
  cpu: [212, 388, 14, 204],
  pcb2: [408, 586, 14, 204],
  bar: [14, 586, 218, 372],
  lineH: 24,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const BAGLAM_NARROW: BaglamLayout = {
  width: 400,
  height: 290,
  font: 11,
  pcb1: [8, 128, 8, 154],
  cpu: [140, 260, 8, 154],
  pcb2: [272, 392, 8, 154],
  bar: [8, 392, 164, 272],
  lineH: 18,
  pad: 8,
  footY: 285,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: BaglamLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// PCB ve işlemci kutularında yazmaç satırları 3. satırdan başlar.
export const REG_ROW = 3;
// Zaman çubuğunun kendisi: x0, x1, y0, y1.
export const barRect = (v: BaglamLayout): Box => {
  const y = rowY(v, v.bar, 1) - v.font + 2;
  return [v.bar[0] + v.pad, v.bar[1] - v.pad, y, y + v.lineH - 2];
};
// Çubuğun bölümleri: ilk görev yüzde 36, çekirdek yüzde 28, ikinci görev yüzde 36.
export const SEGMENTS = [0.36, 0.28, 0.36] as const;

// Deneyin adım metni; anahtarlar src/i18n/baglam-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { cause, target } = stage.p;
  const [a, b] = tasks(target);
  const vars = { a: a.name, b: b.name };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${target}`, vars), part(`hazir-${cause}`, vars)] };
  return {
    title: part('b-gecis'),
    body: [part(`tetik-${cause}`, vars), part(`kaydet-${cause}`, vars), part('sec', vars), part(`yukle-${target}`, vars), part('devam', vars)],
  };
}

export interface BaglamLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): BaglamLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
