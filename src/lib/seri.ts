import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Seri ve paralel iletim: OK mesajının iki baytı iki yoldan gider. Paralel yolda 8 veri teli ve bir saat teli vardır;
// her saat tikinde bir baytın 8 biti yan yana gider. Seri yolda tek tel vardır; 16 bit sırayla, önce D0 gider.
// Alıcı her biti tikin ortasında okur. Paralel kablonun telleri aynı uzunlukta olsa da sinyal hepsinde aynı hızla
// gitmez; bir telin biti saat teline göre biraz önce ya da sonra varır, buna kayma denir. Kayma yarım tiki aşarsa alıcı
// o telin bitini komşu tikten okur.
// Kayma modeli: Cat 6 standardı kablonun çiftleri arasında 100 m'de en çok 45 ns gecikme farkına izin verir, metrede
// 0,45 ns. Bu modelde 8 veri telinin saat teline göre farkı bu aralığa yayılır: en erken tel 0,225 ns önde, en geç tel
// 0,225 ns geride, metre başına.

export const MESSAGE = 'OK';
export const BYTES: readonly number[] = [...MESSAGE].map((ch) => ch.charCodeAt(0));
export const WIRES = 8;
export const SKEW_NS_PER_M = 0.45;
// Her telin saat teline göre farkı, metre başına kaymanın kesri olarak; artı geride, eksi önde demektir.
export const WIRE_SHARE: readonly number[] = [0, 0.3, -0.2, 0.5, -0.35, 0.15, -0.5, 0.4];
export const CLOCKS = [10e6, 100e6, 1e9] as const;
export type Clock = (typeof CLOCKS)[number];
export const LENGTHS = [0.5, 2, 5, 30] as const;
export type Length = (typeof LENGTHS)[number];
// PCIe 3.0 bir hatta saniyede 8 milyar bit gönderir; dersin hızlı seri adımı bu hızdadır.
export const FAST_SERIAL = 8e9;

export const tickNs = (f: number) => 1e9 / f;
export const offsetNs = (i: number, L: number) => L * SKEW_NS_PER_M * (WIRE_SHARE[i] as number);
export const maxOffsetNs = (L: number) => L * SKEW_NS_PER_M * 0.5;
// Alıcının tik k'de okuduğu bit, telin hangi tikinden gelir: 0 aynı tik, -1 önceki, 1 sonraki. Fark tikin kesri olarak
// r'dir; geride kalan tel önceki tikin bitini, önde giden tel sonraki tikin bitini verir. Fark tam yarım tikse bit hala
// doğru okunur, iki yönde de; küçük pay kayan nokta hatası içindir.
export const shiftOf = (i: number, f: number, L: number) => {
  const r = offsetNs(i, L) / tickNs(f);
  const n = Math.max(0, Math.ceil(Math.abs(r) - 0.5 - 1e-9));
  return r > 0 ? -n : n;
};
// Paralel yolun hatasız çalıştığı en yüksek saat: en büyük fark yarım tiki aşmamalı.
export const maxParallelHz = (L: number) => 1e9 / (2 * maxOffsetNs(L));
export const parallelNs = (f: number) => BYTES.length * tickNs(f);
export const serialNs = (f: number) => BYTES.length * WIRES * tickNs(f);

export const bitOf = (byte: number, i: number) => (byte >> i) & 1;
// Paralel yolda alıcının okuduğu baytlar. Mesajdan önce ve sonra hat 0'dadır.
export function readParallel(f: number, L: number): number[] {
  return BYTES.map((_, k) => {
    let v = 0;
    for (let i = 0; i < WIRES; i++) {
      const src = k + shiftOf(i, f, L);
      const b = src >= 0 && src < BYTES.length ? bitOf(BYTES[src] as number, i) : 0;
      v |= b << i;
    }
    return v;
  });
}
// Bitini komşu tikten okuyan teller.
export const shiftedWires = (f: number, L: number) => Array.from({ length: WIRES }, (_, i) => i).filter((i) => shiftOf(i, f, L) !== 0);
// Yanlış okunan bitler: [bayt, tel].
export function wrongBits(f: number, L: number): [number, number][] {
  const got = readParallel(f, L);
  return BYTES.flatMap((b, k) => Array.from({ length: WIRES }, (_, i) => i).filter((i) => bitOf(b, i) !== bitOf(got[k] as number, i)).map((i): [number, number] => [k, i]));
}
// Baytın ekrandaki adı: yazılabilir ASCII ise harfi, değilse 0x ile onaltılık kodu.
export const byteName = (b: number) => (b >= 33 && b <= 126 ? String.fromCharCode(b) : `0x${b.toString(16).toUpperCase().padStart(2, '0')}`);

// Ayırıcı noktadır, ekranda dile göre çevrilir.
export const freqText = (f: number) => (f >= 1e9 ? `${Number((f / 1e9).toPrecision(3))} GHz` : `${Number((f / 1e6).toPrecision(3))} MHz`);
// Seri yol her tikte bir bit gönderir; bit hızı saatle aynı sayıdır ve saniyedeki bit olarak yazılır.
export const bitRateText = (f: number) => (f >= 1e9 ? `${Number((f / 1e9).toPrecision(3))} Gbit/s` : `${Number((f / 1e6).toPrecision(3))} Mbit/s`);
export const timeText = (ns: number) => (ns >= 1000 ? `${Number((ns / 1000).toPrecision(3))} µs` : `${Number(ns.toPrecision(3))} ns`);
export const lengthText = (L: number) => `${L} m`;

export interface Params {
  readonly f: number;
  readonly L: Length;
}
export const LESSON_LENGTH: Length = 5;
export type Show = 'bos' | 'paralel' | 'seri' | 'karsilastir';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { f: 10e6, L: LESSON_LENGTH } },
  { id: 'paralel', show: 'paralel', p: { f: 10e6, L: LESSON_LENGTH } },
  { id: 'seri', show: 'seri', p: { f: 10e6, L: LESSON_LENGTH } },
  { id: 'kayma', show: 'paralel', p: { f: 1e9, L: LESSON_LENGTH } },
  { id: 'hizli', show: 'seri', p: { f: FAST_SERIAL, L: LESSON_LENGTH } },
  { id: 'karsilastir', show: 'karsilastir', p: { f: 1e9, L: LESSON_LENGTH } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'paralel', show: 'paralel', p },
  { id: 'seri', show: 'seri', p },
  { id: 'karsilastir', show: 'karsilastir', p },
];

export const STEP_MS = 3600;
const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});
export const lesson = () => ({ stages: LESSON_STAGES, timeline: clockTimeline(LESSON_STAGES.map((s) => s.id)) });

export const FADE = 0.15;
export interface Frame {
  readonly step: number;
  readonly stage: Stage;
  readonly prev: Stage;
  readonly fade: number;
  // Zaman imlecinin pencerede aldığı yol, 0 ile 1 arası.
  readonly q: number;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export function frameAt(stages: readonly Stage[], now: number): Frame {
  const last = stages.length - 1;
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), last);
  const r = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = stages[step] as Stage;
  const prev = stages[Math.max(0, step - 1)] as Stage;
  if (step === 0) return { step, stage, prev: stage, fade: 1, q: stage.show === 'bos' ? 0 : 1 };
  return { step, stage, prev, fade: clamp01(r / FADE), q: clamp01((r - FADE) / (1 - FADE)) };
}

// Zamanlama penceresi, tik cinsinden: mesajdan önce ve sonra birer boş tik. Paralelde 2, seride 16 veri tiki.
export const windowTicks = (show: Show) => (show === 'seri' ? BYTES.length * WIRES : BYTES.length) + 2;

export interface SeriLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Satırların ilki ve aralığı; adların x'i; gönderenin iki bayt sütunu; kablo; zamanlama penceresi; okunan sütunlar.
  readonly top: number;
  readonly row: number;
  readonly labelX: number;
  readonly sender: readonly [number, number];
  readonly cell: number;
  readonly cable: readonly [number, number];
  readonly diagram: readonly [number, number];
  readonly reader: readonly [number, number];
  readonly footY: number;
}
export const SERI_WIDE: SeriLayout = {
  width: 600,
  height: 400,
  font: 13,
  top: 82,
  row: 28,
  labelX: 14,
  sender: [64, 90],
  cell: 20,
  cable: [112, 170],
  diagram: [184, 498],
  reader: [524, 552],
  footY: 384,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const SERI_NARROW: SeriLayout = {
  width: 400,
  height: 284,
  font: 12,
  top: 62,
  row: 20,
  labelX: 8,
  sender: [44, 62],
  cell: 15,
  cable: [80, 108],
  diagram: [116, 330],
  reader: [348, 370],
  footY: 272,
};
export const rowY = (v: SeriLayout, r: number) => v.top + r * v.row;
// Seri yolda tek satır paralelin ortasındadır.
export const serialRowY = (v: SeriLayout) => rowY(v, 4.5);
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;

// Deneyin adım metinleri; anahtarlar src/i18n/seri-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
function stageText(stage: Stage): LabText {
  const { f, L } = stage.p;
  const vars = {
    f: freqText(f),
    T: timeText(tickNs(f)),
    half: timeText(tickNs(f) / 2),
    L: lengthText(L),
    skew: timeText(maxOffsetNs(L)),
    tp: timeText(parallelNs(f)),
    ts: timeText(serialNs(f)),
  };
  switch (stage.show) {
    case 'paralel': {
      const wires = shiftedWires(f, L);
      const body = [part('paralel', vars)];
      if (wires.length === 0) body.push(part('paralel-dogru', vars));
      else body.push(part('paralel-yanlis', { ...vars, wires: wires.map((i) => `D${i}`).join('|'), got: readParallel(f, L).map(byteName).join('|') }));
      return { title: part('b-paralel'), body };
    }
    case 'seri':
      return { title: part('b-seri'), body: [part('seri', vars), part('seri-saat')] };
    default: {
      const fmax = maxParallelHz(L);
      const tp = parallelNs(fmax);
      const ts = serialNs(FAST_SERIAL);
      const cmp = { L: lengthText(L), fmax: freqText(fmax), tp: timeText(tp), ts: timeText(ts), fs: bitRateText(FAST_SERIAL) };
      return { title: part('b-karsilastir'), body: [part('karsi', cmp), part(tp < ts ? 'karsi-paralel' : 'karsi-seri')] };
    }
  }
}

export interface SeriLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): SeriLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
