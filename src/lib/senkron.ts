import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Senkron ve asenkron iletim: üç baytlık bir mesaj tek telden gider ve alıcı kendi saatiyle okur. Alıcının saati
// gönderenden biraz yavaş olabilir; her bitte okuma anı bitin ortasından biraz daha uzaklaşır, buna kayma denir.
// Asenkron yolda her bayt bir başlangıç biti, 8 veri biti ve bir bitiş bitiyle gider; alıcı her başlangıç bitinin
// kenarında saatini yeniden başlatır, kayma yalnız bir bayt boyunca birikir. Senkron yolda baytlar bir bayrak baytının
// ardından aralıksız gider; alıcı saatini ya yalnız ilk kenarda hizalar ya da saat kurtarmayla her kenarda düzeltir.
// Zaman bit cinsindendir: gönderenin bir biti 1 sürer. Bitler en düşük bitten başlayarak gider.

export const DATA = { net: [0x4e, 0x45, 0x54], nul: [0x00, 0x00, 0x00] } as const;
export const DATAS = ['net', 'nul'] as const;
export type DataKey = (typeof DATAS)[number];
// Senkron bloğun başındaki bayrak; HDLC'deki gibi 01111110.
export const FLAG = 0x7e;
// Alıcının saatinin yavaşlığı, yüzde.
export const DRIFTS = [0, 1, 3, 6] as const;
export type Drift = (typeof DRIFTS)[number];
export const FRAME_BITS = 10;
// Asenkron çerçevelerin arasındaki boşluk, bit cinsinden; gönderen baytı hazır olunca yollar, boşluk düzensizdir.
export const GAPS: readonly number[] = [1.5, 0.75];
// Zaman penceresi: mesajdan önce ve sonra hat boşta, 1 seviyesindedir.
export const WINDOW: readonly [number, number] = [-2, 34.5];

export const bitOf = (byte: number, i: number) => ((byte >> i) & 1) as 0 | 1;
// Baytın ekrandaki adı: yazılabilir ASCII ise harfi, değilse 0x ile onaltılık kodu. Tırnak, parantez ve # da kodla
// yazılır; # mdx ön bilgisinde yorum başlatır.
const PLAIN = (b: number) => b >= 33 && b <= 126 && !'"()#'.includes(String.fromCharCode(b));
export const byteName = (b: number) => (PLAIN(b) ? String.fromCharCode(b) : `0x${b.toString(16).toUpperCase().padStart(2, '0')}`);
// Baytlar yazılabilir harflerse bitişik bir kelime, değilse boşlukla ayrılmış kodlar.
export const wordOf = (bytes: readonly number[]) => {
  const names = bytes.map(byteName);
  return names.every((n) => n.length === 1) ? names.join('') : names.join(' ');
};
export const bitsText = (b: number) => b.toString(2).padStart(8, '0');

export type Mode = 'asenkron' | 'senkron' | 'kurtarma';
export type CellKind = 'baslangic' | 'veri' | 'bitis' | 'bayrak';
// Hatta giden bir bit: zaman aralığı, seviyesi, türü; veri ve bayrak bitlerinde hangi baytın kaçıncı biti olduğu.
// Bayrağın bayt numarası -1'dir.
export interface Cell {
  readonly start: number;
  readonly level: 0 | 1;
  readonly kind: CellKind;
  readonly byte: number;
  readonly bit: number;
}

export const frameStarts = (): number[] => {
  const out = [0];
  for (const g of GAPS) out.push((out[out.length - 1] as number) + FRAME_BITS + g);
  return out;
};

export function cellsOf(mode: Mode, data: DataKey): Cell[] {
  const bytes = DATA[data];
  if (mode === 'asenkron') {
    return frameStarts().flatMap((s, k): Cell[] => [
      { start: s, level: 0, kind: 'baslangic', byte: k, bit: -1 },
      ...Array.from({ length: 8 }, (_, i): Cell => ({ start: s + 1 + i, level: bitOf(bytes[k] as number, i), kind: 'veri', byte: k, bit: i })),
      { start: s + 9, level: 1, kind: 'bitis', byte: k, bit: -1 },
    ]);
  }
  return [FLAG, ...bytes].flatMap((b, k) => Array.from({ length: 8 }, (_, i): Cell => ({ start: k * 8 + i, level: bitOf(b, i), kind: k === 0 ? 'bayrak' : 'veri', byte: k - 1, bit: i })));
}

// Hattın t anındaki seviyesi; bir bitin içinde değilse hat boştadır.
export function levelAt(cells: readonly Cell[], t: number): 0 | 1 {
  const c = cells.find((x) => t >= x.start && t < x.start + 1);
  return c ? c.level : 1;
}

// Seviyenin değiştiği anlar ve yönü: down 1'den 0'a.
export function edgesOf(cells: readonly Cell[]): { t: number; down: boolean }[] {
  const times = [...new Set(cells.flatMap((c) => [c.start, c.start + 1]))].sort((a, b) => a - b);
  const out: { t: number; down: boolean }[] = [];
  for (const t of times) {
    const before = levelAt(cells, t - 1e-9);
    const after = levelAt(cells, t);
    if (before !== after) out.push({ t, down: after === 0 });
  }
  return out;
}

// Alıcının bir okuması: ne zaman, ne okudu, ne okumalıydı; okuduğu bit hangi baytın hangi biti. Bitin ortasına göre
// kayma bit cinsindendir. aligned, alıcının saatini bu okumadan hemen önce bir kenarda yeniden hizaladığını söyler.
export interface Sample {
  readonly t: number;
  readonly got: 0 | 1;
  readonly want: 0 | 1;
  readonly kind: CellKind;
  readonly byte: number;
  readonly bit: number;
  readonly offset: number;
  readonly aligned: boolean;
}
export interface Reception {
  readonly samples: readonly Sample[];
  // Alıcının elde ettiği veri baytları ve senkron yolda bayrak.
  readonly bytes: readonly number[];
  readonly flag?: number;
}

const ratio = (d: number) => 1 + d / 100;

export function receive(mode: Mode, data: DataKey, d: number): Reception {
  const cells = cellsOf(mode, data);
  const edges = edgesOf(cells);
  const Tr = ratio(d);
  const samples: Sample[] = [];
  const push = (t: number, slot: Cell, aligned: boolean, center: number) =>
    samples.push({ t, got: levelAt(cells, t), want: slot.level, kind: slot.kind, byte: slot.byte, bit: slot.bit, offset: t - center, aligned });
  if (mode === 'asenkron') {
    let search = -Infinity;
    const frames = frameStarts();
    for (let k = 0; k < frames.length; k++) {
      const e = edges.find((x) => x.down && x.t >= search);
      if (!e) break;
      for (let j = 0; j < FRAME_BITS; j++) {
        const slot = cells[k * FRAME_BITS + j] as Cell;
        push(e.t + (j + 0.5) * Tr, slot, j === 0, slot.start + 0.5);
      }
      search = e.t + (FRAME_BITS - 0.5) * Tr;
    }
    const bytes = frameStarts().map((_, k) =>
      samples
        .filter((s) => s.byte === k && s.kind === 'veri')
        .reduce((v, s) => v | (s.got << s.bit), 0),
    );
    return { samples, bytes };
  }
  const first = edges.find((x) => x.down)?.t ?? 0;
  let anchor = first;
  let n = 0;
  let prev = first;
  for (let j = 0; j < cells.length; j++) {
    let t = anchor + (n + 0.5) * Tr;
    let aligned = j === 0;
    if (mode === 'kurtarma') {
      const seen = edges.filter((x) => x.t > prev && x.t <= t && x.t > anchor);
      if (seen.length > 0) {
        anchor = (seen[seen.length - 1] as { t: number }).t;
        n = 0;
        t = anchor + 0.5 * Tr;
        aligned = true;
      }
    }
    const slot = cells[j] as Cell;
    push(t, slot, aligned, slot.start + 0.5);
    n++;
    prev = t;
  }
  const byteAt = (k: number) => samples.slice(k * 8, k * 8 + 8).reduce((v, s, i) => v | (s.got << i), 0);
  return { samples, bytes: [1, 2, 3].map(byteAt), flag: byteAt(0) };
}

export const wrongOf = (r: Reception) => r.samples.filter((s) => s.got !== s.want);
// Okumanın bitin ortasından en büyük uzaklığı, bit cinsinden.
export const maxOffset = (r: Reception) => Math.max(...r.samples.map((s) => Math.abs(s.offset)));
// Asenkron yolun kaldırabildiği en büyük yavaşlık: bitiş bitinin ortası 9,5 bit sonradır, kayma yarım biti aşmamalı.
export const ASYNC_LIMIT = 0.5 / (FRAME_BITS - 0.5);
// Senkron bloktaki en uzun aynı bit dizisi; kurtarmalı alıcı bu dizi boyunca kenar görmez.
export function longestRun(data: DataKey): number {
  const bits = cellsOf('senkron', data).map((c) => c.level);
  let best = 1;
  let run = 1;
  for (let i = 1; i < bits.length; i++) {
    run = bits[i] === bits[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

// Verim: gönderilen bitlerin ne kadarı veridir. Asenkron yol her bayta 2 bit ekler, senkron yol bloğa bir bayrak baytı.
export const asyncBits = (n: number) => n * FRAME_BITS;
export const syncBits = (n: number) => n * 8 + 8;
export const efficiency = (bits: number, n: number) => (n * 8) / bits;
export const BLOCKS = [3, 1000] as const;

// Ayırıcı noktadır, ekranda dile göre çevrilir.
export const numText = (x: number) => `${Number(x.toPrecision(3))}`;
export const percentText = (x: number) => numText(x * 100);

export interface Params {
  readonly d: Drift;
  readonly data: DataKey;
}
export type Show = 'bos' | Mode | 'verim';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'bos', p: { d: 0, data: 'net' } },
  { id: 'asenkron', show: 'asenkron', p: { d: 0, data: 'net' } },
  { id: 'asenkron-kayma', show: 'asenkron', p: { d: 3, data: 'net' } },
  { id: 'senkron', show: 'senkron', p: { d: 0, data: 'net' } },
  { id: 'senkron-kayma', show: 'senkron', p: { d: 3, data: 'net' } },
  { id: 'kurtarma', show: 'kurtarma', p: { d: 3, data: 'net' } },
  { id: 'verim', show: 'verim', p: { d: 3, data: 'net' } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'asenkron', show: 'asenkron', p },
  { id: 'senkron', show: 'senkron', p },
  { id: 'kurtarma', show: 'kurtarma', p },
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

export interface SenkronLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly labelX: number;
  // Zaman ekseninin x aralığı.
  readonly diagram: readonly [number, number];
  readonly legendY: number;
  readonly sentY: number;
  readonly clockY: number;
  // Hattın üst ve alt sınırı; bit değerleri altında yazılır.
  readonly line: readonly [number, number];
  readonly valuesY: number;
  readonly receiverY: number;
  readonly readY: number;
  // Kayma göstergesinin üst ve alt sınırı; alt sınır sıfır kaymadır.
  readonly gauge: readonly [number, number];
  readonly footY: number;
}
export const SENKRON_WIDE: SenkronLayout = {
  width: 600,
  height: 400,
  font: 13,
  labelX: 14,
  diagram: [66, 586],
  legendY: 50,
  sentY: 84,
  clockY: 104,
  line: [118, 190],
  valuesY: 205,
  receiverY: 224,
  readY: 256,
  gauge: [286, 352],
  footY: 384,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const SENKRON_NARROW: SenkronLayout = {
  width: 400,
  height: 286,
  font: 12,
  labelX: 8,
  diagram: [46, 392],
  legendY: 38,
  sentY: 60,
  clockY: 72,
  line: [82, 130],
  valuesY: 142,
  receiverY: 156,
  readY: 180,
  gauge: [200, 250],
  footY: 276,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const xOf = (v: SenkronLayout, t: number) => v.diagram[0] + ((t - WINDOW[0]) / (WINDOW[1] - WINDOW[0])) * (v.diagram[1] - v.diagram[0]);
// Kayma göstergesinin tavanı, bit cinsinden; yarım bit eşiği ortadadır.
export const GAUGE_MAX = 1;

// Deneyin adım metinleri; anahtarlar src/i18n/senkron-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
const names = (bytes: readonly number[]) => bytes.map(byteName).join('|');
function stageText(stage: Stage): LabText {
  const { d, data } = stage.p;
  const mode = stage.show as Mode;
  const r = receive(mode, data, d);
  const wrong = wrongOf(r);
  const clock = d === 0 ? part('saat-esit') : part('saat-yavas', { d });
  const max = numText(maxOffset(r));
  const result = wrong.length === 0 ? part('dogru', { got: names(r.bytes) }) : part(wrong.length === 1 ? 'yanlis-bir' : 'yanlis', { n: wrong.length, want: names(DATA[data]), got: names(r.bytes) });
  const msg = { data: names(DATA[data]) };
  switch (mode) {
    case 'asenkron':
      return { title: part('b-asenkron'), body: [part('asenkron', msg), clock, part('asenkron-kayma', { max }), result] };
    case 'senkron':
      return { title: part('b-senkron'), body: [part('senkron', msg), clock, part('senkron-kayma', { max }), result] };
    default:
      return {
        title: part('b-kurtarma'),
        body: [part('kurtarma', { run: longestRun(data) }), clock, ...(wrong.length > 0 ? [part('kurtarma-yanlis'), result] : [result])],
      };
  }
}

export interface SenkronLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): SenkronLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((s) => `${prefix}${s.id}`)), texts: stages.map(stageText) };
}
