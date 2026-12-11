import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Kesmeler. Bir aygıtın işlemciye bir olayı bildirmesinin iki yolu vardır. Yoklamada işlemci aygıta belli aralıklarla
// olay var mı diye sorar; olay seyrekse soruların çoğu boşa gider. Kesmede aygıt bir hattan sinyal gönderir. İşlemci o
// anki komutu bitirir, dönüş adresini ve bayrakları yığına kaydeder, kesme vektör tablosunda bu kesmenin satırına bakar
// ve oradaki işleyiciye atlar. İşleyici işini yapar ve kesmenin bittiğini bildirir; iretq yığındaki değerleri geri
// yükler ve program kaldığı yerden sürer.
//
// Vektör numaraları x86'da klasik 8259 kesme denetleyicisi düzenidir: IRQ n, vektör 32 + n. Bugünkü Linux eski aygıtları
// 0x30 + n'ye koyar ve APIC ile vektörleri açılışta dağıtır; ders klasik düzeni anlatır.

export const DEVICES = ['klavye', 'ag', 'disk', 'zamanlayici'] as const;
export type Device = (typeof DEVICES)[number];
export const METHODS = ['kesme', 'yoklama'] as const;
export type Method = (typeof METHODS)[number];

export const IRQ: Readonly<Record<Device, number>> = { zamanlayici: 0, klavye: 1, ag: 11, disk: 14 };
export const vectorOf = (d: Device) => 32 + IRQ[d];
// Tablodaki sıra vektör numarasına göredir.
export const TABLE: readonly Device[] = [...DEVICES].sort((a, b) => vectorOf(a) - vectorOf(b));
export const HANDLER: Readonly<Record<Device, string>> = {
  klavye: 'klavye_isleyici',
  ag: 'ag_isleyici',
  disk: 'disk_isleyici',
  zamanlayici: 'zaman_isleyici',
};
// Saniyedeki olay sayısı: yazan bir kişinin tuşları, sıradan bir ağ trafiği, disk okumaları ve Linux'un 250 Hz saati.
export const RATE: Readonly<Record<Device, number>> = { klavye: 5, ag: 200, disk: 100, zamanlayici: 250 };
// Yoklama saniyede 1000 kez, yani milisaniyede bir yapılır; olay ortalama yarım aralık bekler.
export const POLLS = 1000;
export const POLL_WAIT_MS = 1000 / POLLS / 2;
export const wasted = (d: Device) => POLLS - RATE[d];
// Kesmeyle çekirdek yığınına kaydedilen değerler, işlemcinin koyduğu sırayla: 64 bit kipte işlemci önce programın yığın
// kesimini ve yığın adresini, sonra bayrakları, kod kesimini ve dönüş adresini koyar. CS 0x33 programın kullanıcı
// kipinde olduğunu gösterir; bu yüzden işlemci önce çekirdek yığınına geçer. En son konan RIP en üstte durur.
export const PROGRAM_RIP = '0x401a2c';
export const SAVED: readonly (readonly [string, string])[] = [
  ['SS', '0x2b'],
  ['RSP', '0x7ffd5e40'],
  ['RFLAGS', '0x246'],
  ['CS', '0x33'],
  ['RIP', PROGRAM_RIP],
];

export interface Params {
  readonly device: Device;
  readonly method: Method;
}
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((method) => DEVICES.map((device) => ({ device, method })));

// Kesmenin beş evresi; ilerleyiş 0 ile 5 arasıdır: istek, kaydetme, tablo, işleyici ve dönüş.
export const PHASES = ['istek', 'kaydet', 'tablo', 'isleyici', 'donus'] as const;
export type Phase = (typeof PHASES)[number];

export type Show = 'bos' | 'kesme' | 'yoklama';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
  // Kesmede adımın oynattığı ilerleyiş aralığı, 0 ile 5 arası.
  readonly from: number;
  readonly to: number;
}
const KEY: Params = { device: 'klavye', method: 'kesme' };
const phase = (id: string, k: number): Stage => ({ id, show: 'kesme', p: KEY, from: k, to: k + 1 });
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: KEY, from: 0, to: 0 },
  { id: 'yoklama', show: 'yoklama', p: { ...KEY, method: 'yoklama' }, from: 0, to: 0 },
  phase('kesme', 0),
  phase('kaydet', 1),
  phase('tablo', 2),
  phase('isleyici', 3),
  phase('donus', 4),
  { id: 'zamanlayici', show: 'kesme', p: { device: 'zamanlayici', method: 'kesme' }, from: 0, to: 5 },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'bos', p, from: 0, to: 0 },
  { id: 'olay', show: p.method, p, from: 0, to: 5 },
];

export const STEP_MS = 4500;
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

// Sahne o anda neyi gösterir. Kesmede ilerleyiş adımın aralığında q ile yürür.
export function visible(stage: Stage, q: number) {
  const kesme = stage.show === 'kesme';
  const pos = kesme ? stage.from + (stage.to - stage.from) * q : 0;
  // Yığındaki değer sayısı: kaydetmede birer birer dolar, dönüşte birer birer boşalır.
  const n = SAVED.length;
  const saved = !kesme || pos < 1 ? 0 : pos < 2 ? Math.min(n, Math.ceil((pos - 1) * n)) : pos < 4 ? n : Math.max(0, n - Math.ceil((pos - 4) * n));
  const polling = stage.show === 'yoklama';
  return {
    pos,
    // Sinyal aygıttan işlemciye yolda: 0 ile 1 arası.
    pulse: kesme && pos < 0.5 ? pos / 0.5 : null,
    irq: kesme && pos >= 0.5,
    saved,
    row: kesme && pos >= 2.4,
    // İşleyici tablo adımının sonunda değil, kendi adımında başlar.
    handler: kesme && pos > 3,
    action: kesme && pos >= 3.35,
    eoi: kesme && pos >= 3.7,
    // İşlemcinin çalıştırdığı yer: işleyici mi, program mı.
    inHandler: kesme && pos > 3 && pos < 4.6,
    resumed: kesme && pos >= 4.8,
    // Yoklamada sorular ve olaylar zamanla sayılır; boşa giden soruların sayısı sonda görünür.
    polls: polling ? Math.round(POLLS * q) : 0,
    events: polling ? Math.round(RATE[stage.p.device] * q) : 0,
    waste: polling && q >= 0.75,
  };
}

export type Box = readonly [number, number, number, number];
export interface KesmeLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte aygıtlar, ortada işlemci ve tablo, altta yığın ve işleyici.
  readonly devices: Box;
  readonly cpu: Box;
  readonly table: Box;
  readonly stack: Box;
  readonly handler: Box;
  readonly gap: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const KESME_WIDE: KesmeLayout = {
  width: 600,
  height: 400,
  font: 13,
  devices: [14, 586, 14, 66],
  cpu: [14, 314, 98, 230],
  table: [326, 586, 98, 230],
  stack: [14, 314, 244, 362],
  handler: [326, 586, 244, 362],
  gap: 12,
  lineH: 24,
  pad: 12,
  footY: 386,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const KESME_NARROW: KesmeLayout = {
  width: 400,
  height: 290,
  font: 11,
  devices: [8, 392, 8, 46],
  cpu: [8, 196, 70, 166],
  table: [204, 392, 70, 166],
  stack: [8, 196, 174, 262],
  handler: [204, 392, 174, 262],
  gap: 6,
  lineH: 18,
  pad: 8,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: KesmeLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Yığın hücreleri kutunun solunda alttan üste dizilir; başlık sağda durur. k = 0 ilk konan değerdir ve en alttadır.
export const STACK_EDGE = 6;
export const stackCellW = (v: KesmeLayout) => Math.min(170, Math.round((v.stack[1] - v.stack[0] - 2 * v.pad) * 0.62));
export const stackCell = (v: KesmeLayout, k: number): Box => {
  const S = v.stack;
  const step = (S[3] - S[2] - 2 * STACK_EDGE) / SAVED.length;
  const y1 = S[3] - STACK_EDGE - k * step;
  return [S[0] + v.pad, S[0] + v.pad + stackCellW(v), y1 - step + 2, y1];
};
export const deviceCell = (v: KesmeLayout, k: number): readonly [number, number] => {
  const w = (v.devices[1] - v.devices[0] - v.gap * (DEVICES.length - 1)) / DEVICES.length;
  const x0 = v.devices[0] + k * (w + v.gap);
  return [x0, x0 + w];
};

// Deneyin adım metni; anahtarlar src/i18n/kesme-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const d = stage.p.device;
  const vars = { d: `@${d}`, irq: IRQ[d], v: vectorOf(d), e: RATE[d], w: wasted(d) };
  if (stage.show === 'bos') return { title: part('b-hazir'), body: [part(`hazir-${stage.p.method}`, vars)] };
  if (stage.show === 'yoklama') {
    const body = [part('yoklama', vars)];
    if (d === 'ag' || d === 'zamanlayici') body.push(part(`yoklama-${d}`));
    return { title: part('b-yoklama'), body };
  }
  return { title: part('b-kesme'), body: [part('istek', vars), part('kaydet', vars), part(`a-${d}`), part('donus')] };
}

export interface KesmeLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): KesmeLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
