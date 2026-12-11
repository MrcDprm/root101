import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Çekirdek ve kullanıcı kipi. İşlemcinin bir kip biti vardır; x86'da bu, halka denen ayrıcalık düzeyidir. Çekirdek halka
// 0'da, uygulamalar halka 3'te çalışır; 1 ve 2 bugünkü işletim sistemlerinde kullanılmaz. Halka 3'te ayrıcalıklı komutlar,
// örneğin kesmeleri kapatan cli ya da aygıta doğrudan yazan out, çalışmaz. İşlemci onları çalıştırmak yerine bir tuzakla
// çekirdeğe geçer ve çekirdek süreci sonlandırır. Çekirdek alanındaki bellek sayfaları da yalnız halka 0'a açıktır.
// Uygulamanın çekirdeğe meşru yolu sistem çağrısıdır: syscall komutu kipi çekirdeğe çevirir ve işlemciyi çekirdeğin
// belirlediği tek bir giriş noktasına götürür.

export const INSTRUCTIONS = ['topla', 'kendi', 'cekirdek', 'cli', 'out', 'syscall'] as const;
export type Instruction = (typeof INSTRUCTIONS)[number];
export const RUNNERS = ['uygulama', 'cekirdek'] as const;
export type Runner = (typeof RUNNERS)[number];
// Komutların makine dilindeki yazılışı.
export const ASM: Readonly<Record<Instruction, string>> = {
  topla: 'add rax, rbx',
  kendi: 'mov rax, [0x7ffd1000]',
  cekirdek: 'mov rax, [0xffff888000001000]',
  cli: 'cli',
  out: 'out 0x60, al',
  syscall: 'syscall',
};
// Ayrıcalıklı komutlar ve çekirdek alanına erişen komutlar.
export const PRIVILEGED: readonly Instruction[] = ['cli', 'out'];
export const KERNEL_MEMORY: readonly Instruction[] = ['cekirdek'];
export const touchesMemory = (i: Instruction) => i === 'kendi' || i === 'cekirdek';

export interface Params {
  readonly instr: Instruction;
  readonly runner: Runner;
}

// Sonuç. Çalıştı; tuzak, yani ayrıcalıklı komut ya da çekirdek sayfası yüzünden işlemcinin çekirdeğe geçmesi; geçiş,
// yani sistem çağrısıyla çekirdeğe gidip geri dönmek; doğrudan, yani çekirdeğin işi sistem çağrısı olmadan yapması.
export type Result = 'calisti' | 'tuzak' | 'gecis' | 'dogrudan';
// Tuzağın türü: ayrıcalıklı komutta genel koruma hatası, çekirdek sayfasında sayfa hatası.
export type Fault = 'koruma' | 'sayfa';
export interface Outcome {
  readonly result: Result;
  readonly fault: Fault | null;
  // Süreç sonlandırıldı mı.
  readonly killed: boolean;
}
export function outcome(p: Params): Outcome {
  if (p.runner === 'cekirdek') return { result: p.instr === 'syscall' ? 'dogrudan' : 'calisti', fault: null, killed: false };
  if (p.instr === 'syscall') return { result: 'gecis', fault: null, killed: false };
  if (PRIVILEGED.includes(p.instr)) return { result: 'tuzak', fault: 'koruma', killed: true };
  if (KERNEL_MEMORY.includes(p.instr)) return { result: 'tuzak', fault: 'sayfa', killed: true };
  return { result: 'calisti', fault: null, killed: false };
}

export const ALL_PARAMS: readonly Params[] = RUNNERS.flatMap((runner) => INSTRUCTIONS.map((instr) => ({ instr, runner })));

export type Show = 'bos' | 'komut';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
const APP: Params = { instr: 'topla', runner: 'uygulama' };
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: APP },
  { id: 'kullanici', show: 'komut', p: APP },
  { id: 'ayricalikli', show: 'komut', p: { ...APP, instr: 'cli' } },
  { id: 'bellek', show: 'komut', p: { ...APP, instr: 'cekirdek' } },
  { id: 'cagri', show: 'komut', p: { ...APP, instr: 'syscall' } },
  { id: 'cekirdekte', show: 'komut', p: { instr: 'cli', runner: 'cekirdek' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p },
  { id: 'komut', show: 'komut', p },
];

export const STEP_MS = 4500;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

// Adımın içindeki sıra: komut gelir, kip denetlenir, sonuç yazar. Tuzakta işlemci sonuçtan sonra çekirdeğe geçer ve
// süreç sonlanır; sistem çağrısında çekirdeğe geçer, işi yapar ve geri döner.
export const FETCH_AT = 0.15;
export const CHECK_AT = 0.32;
export const RESULT_AT = 0.5;
export const KERNEL_AT = 0.62;
export const BACK_AT = 0.85;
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

// İşlemcinin o anki halkası: 3 ya da 0. Geçişte 0 ile 1 arası bir ara değer döner ki sahnedeki nokta kayarak gitsin.
const MOVE = 0.1;
export function ringAt(p: Params, show: Show, q: number): number {
  if (p.runner === 'cekirdek') return 0;
  if (show === 'bos') return 3;
  const r = outcome(p).result;
  // Çekirdeğe iniş KERNEL_AT'ten önce MOVE süresinde olur; dönüş BACK_AT'ten önce.
  const down = clamp01((q - (KERNEL_AT - MOVE)) / MOVE);
  if (r === 'tuzak') return 3 * (1 - down);
  if (r === 'gecis') {
    const up = clamp01((q - (BACK_AT - MOVE)) / MOVE);
    return 3 * (1 - down) + 3 * up;
  }
  return 3;
}

export function visible(p: Params, show: Show, q: number) {
  const on = show === 'komut';
  const t = on ? q : 0;
  const o = outcome(p);
  return {
    instr: on && t >= FETCH_AT,
    check: on && t >= CHECK_AT,
    result: on && t >= RESULT_AT,
    // Çekirdek tuzağı ya da çağrıyı karşıladı.
    kernel: on && t >= KERNEL_AT && (o.result === 'tuzak' || o.result === 'gecis'),
    killed: on && t >= BACK_AT && o.killed,
    back: on && t >= BACK_AT && o.result === 'gecis',
    ring: ringAt(p, show, q),
  };
}

export type Box = readonly [number, number, number, number];
export interface KipLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Halkaların merkezi ve yarıçapları: dıştan içe halka 3, 2, 1 ve 0.
  readonly cx: number;
  readonly cy: number;
  readonly radii: readonly [number, number, number, number];
  // Kutular: x0, x1, y0, y1.
  readonly cpu: Box;
  readonly memory: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const KIP_WIDE: KipLayout = {
  width: 600,
  height: 400,
  font: 13,
  cx: 150,
  cy: 190,
  radii: [136, 104, 82, 58],
  cpu: [314, 586, 20, 200],
  memory: [314, 586, 216, 340],
  lineH: 28,
  pad: 12,
  footY: 384,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const KIP_NARROW: KipLayout = {
  width: 400,
  height: 290,
  font: 11,
  cx: 88,
  cy: 128,
  radii: [82, 60, 47, 34],
  cpu: [180, 392, 8, 150],
  memory: [180, 392, 160, 254],
  lineH: 22,
  pad: 8,
  footY: 279,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: KipLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// İşlemcinin noktası: sol alt çaprazda, halka değerine göre içe ya da dışa. 3'te halka 3 bandının ortası, 0'da merkezin
// kenarına yakın, ortadaki yazıların altında.
export const dotAt = (v: KipLayout, ring: number) => {
  const [r3, r2, , r0] = v.radii;
  const d = r0 * 0.78 + (ring / 3) * ((r3 + r2) / 2 - r0 * 0.78);
  const a = (3 * Math.PI) / 4;
  return { x: v.cx + Math.cos(a) * d, y: v.cy + Math.sin(a) * d, r: v.width < 500 ? 6 : 8 };
};
// Bellek çubuğu: kullanıcı alanı solda, çekirdek alanı sağda. x0, x1, y0, y1 ve ikisinin sınırı.
export const memoryBar = (v: KipLayout) => {
  const x0 = v.memory[0] + v.pad;
  const x1 = v.memory[1] - v.pad;
  const y0 = rowY(v, v.memory, 0) + (v.width < 500 ? 16 : 20);
  const h = v.width < 500 ? 26 : 34;
  return { x0, x1, y0, y1: y0 + h, split: (x0 + x1) / 2 };
};

// Deneyin adım metni; anahtarlar src/i18n/kip-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function resultKey(p: Params): string {
  const o = outcome(p);
  if (o.result === 'tuzak') return `tuzak-${o.fault}`;
  if (o.result === 'calisti') return `calisti-${p.runner}`;
  return o.result;
}
function stageText(stage: Stage): LabText {
  const p = stage.p;
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${p.runner}`)] };
  // Çekirdek uygulamanın belleğini okurken bu, onun kendi belleği değildir; metni ayrıdır.
  const instrKey = p.instr === 'kendi' && p.runner === 'cekirdek' ? 'k-kendi-cekirdek' : `k-${p.instr}`;
  return { title: part('b-komut'), body: [part(instrKey, { w: `@${p.runner}` }), part(resultKey(p))] };
}

export interface KipLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): KipLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
