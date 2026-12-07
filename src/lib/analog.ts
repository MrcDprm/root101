import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Analog ve sayısal: aynı ses iki yoldan gider. Analog yolda sinyal üç hat parçasından geçer; her parça sinyali yarıya
// indirir ve gürültü ekler, yükselteç sinyali gürültüsüyle birlikte iki katına çıkarır. Sahnede Y1 ve Y2 çizilidir;
// üçüncü yükselteç hoparlörün girişindedir, bu yüzden döngü üç parçanın her birinde GAIN ile çarpar. Sayısal yolda ADC sesi örnekler,
// nicemler ve bitlere çevirir; her tekrarlayıcı biti eşikle okuyup temiz olarak yeniden üretir, DAC sesi geri kurar.
// Gürültünün tohumu ayarlardan gelir; aynı ayar her açılışta aynı sinyali verir.

export type Bits = 2 | 3 | 4;
export type Rate = 4 | 8 | 16;
export type Noise = 'zayif' | 'guclu';
export const BITS: readonly Bits[] = [2, 3, 4];
export const RATES: readonly Rate[] = [4, 8, 16];
export const NOISES: readonly Noise[] = ['zayif', 'guclu'];

export interface AnalogParams {
  readonly bits: Bits;
  // Pencere 1 ms; rate pencere başına örnek, yani kHz cinsinden örnekleme hızı.
  readonly rate: Rate;
  readonly noise: Noise;
}
export const ANALOG_DEFAULT: AnalogParams = { bits: 3, rate: 8, noise: 'zayif' };
export const sameParams = (a: AnalogParams, b: AnalogParams) => a.bits === b.bits && a.rate === b.rate && a.noise === b.noise;
export const ALL_PARAMS: readonly AnalogParams[] = BITS.flatMap((bits) => RATES.flatMap((rate) => NOISES.map((noise) => ({ bits, rate, noise }))));

// Ses: 1 kHz ve 3 kHz iki ton, 1 ms boyunca. t milisaniyedir.
export const TONES = [1, 3] as const;
export const signalAt = (t: number) => 0.6 * Math.sin(2 * Math.PI * t) + 0.3 * Math.sin(2 * Math.PI * 3 * t + 0.5);
// Analog sinyal pencere başına POINTS noktayla çizilir; 4, 8 ve 16'ya bölünür, örnek anları noktalara denk gelir.
export const POINTS = 96;
export const SEGMENTS = 3;
// Her hat parçası sinyali yarıya indirir; yükselteç iki katına çıkarır. Gürültü parçanın sonunda, yükselteçten önce eklenir.
export const ATTEN = 0.5;
export const GAIN = 2;
export const NOISE_AMP: Readonly<Record<Noise, number>> = { zayif: 0.08, guclu: 0.52 };
// Sayısal hatta bit seviyesi ±1 V; tekrarlayıcı bitin ortasındaki ölçümü 0 V eşiğiyle karşılaştırır.
export const LINE_V = 1;
export const SUB = 6;
export const MID = 3;

export type Bit = 0 | 1;

export interface LineSegment {
  // Parçanın sonuna varan gerilim, bit başına SUB nokta, ve tekrarlayıcının yeniden ürettiği bitler.
  readonly arrived: readonly number[];
  readonly out: readonly Bit[];
  // Bu parçada ters okunan bitler.
  readonly flipped: readonly number[];
}

export interface AnalogRun {
  readonly params: AnalogParams;
  readonly original: readonly number[];
  // Analog yolun her aşamasındaki sinyal: 0 mikrofon, s parça s'nin sonundaki yükseltecin çıkışı.
  readonly analog: readonly (readonly number[])[];
  // Örnekler, seviye numaraları, nicemlenmiş değerler ve kodlar.
  readonly samples: readonly number[];
  readonly levels: readonly number[];
  readonly quantized: readonly number[];
  readonly codes: readonly string[];
  readonly bits: readonly Bit[];
  readonly line: readonly LineSegment[];
  // DAC'nin aldığı seviyeler ve değerler.
  readonly receivedLevels: readonly number[];
  readonly receivedValues: readonly number[];
  // Örnek anlarındaki ortalama hata, mV.
  readonly analogErr: number;
  readonly digitalErr: number;
}

function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const round3 = (v: number) => Math.round(v * 1000) / 1000;

export const levelCount = (bits: Bits) => 2 ** bits;
// Seviye aralığı -1 V ile +1 V; seviyeler aralığı eşit parçalara böler, değer parçanın ortasıdır.
export const levelOf = (x: number, bits: Bits) => Math.min(levelCount(bits) - 1, Math.max(0, Math.floor(((x + 1) / 2) * levelCount(bits))));
export const levelValue = (k: number, bits: Bits) => -1 + ((k + 0.5) * 2) / levelCount(bits);
export const stepMv = (bits: Bits) => 2000 / levelCount(bits);

export function simulate(params: AnalogParams): AnalogRun {
  const { bits, rate, noise } = params;
  // Analog ve sayısal yolun gürültüsü ayrı dizilerden gelir; güçlü ve zayıf gürültü aynı biçimde, farklı büyüklükte olur.
  const amp = NOISE_AMP[noise];
  const nextA = random(seedOf(`analog|${bits}|${rate}`));
  const nextD = random(seedOf(`sayisal|${bits}|${rate}`));
  const original = Array.from({ length: POINTS }, (_, k) => round3(signalAt(k / POINTS)));
  const analog: number[][] = [original];
  for (let s = 0; s < SEGMENTS; s++) {
    const prev = analog[s] as number[];
    analog.push(prev.map((v) => round3(GAIN * (ATTEN * v + (nextA() * 2 - 1) * amp))));
  }
  const samples = Array.from({ length: rate }, (_, i) => original[(i * POINTS) / rate] as number);
  const levels = samples.map((x) => levelOf(x, bits));
  const quantized = levels.map((k) => round3(levelValue(k, bits)));
  const codes = levels.map((k) => k.toString(2).padStart(bits, '0'));
  const tx = codes.flatMap((c) => [...c].map((b) => Number(b) as Bit));
  const line: LineSegment[] = [];
  let cur: readonly Bit[] = tx;
  for (let s = 0; s < SEGMENTS; s++) {
    const arrived = cur.flatMap((b) => Array.from({ length: SUB }, () => round3((b === 1 ? LINE_V : -LINE_V) * ATTEN + (nextD() * 2 - 1) * amp)));
    const out = cur.map((_, i): Bit => ((arrived[i * SUB + MID] as number) > 0 ? 1 : 0));
    line.push({ arrived, out, flipped: out.flatMap((b, i) => (b !== cur[i] ? [i] : [])) });
    cur = out;
  }
  const receivedLevels = samples.map((_, i) => parseInt(cur.slice(i * bits, i * bits + bits).join(''), 2));
  const receivedValues = receivedLevels.map((k) => round3(levelValue(k, bits)));
  const final = analog[SEGMENTS] as number[];
  const mean = (xs: number[]) => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 1000);
  return {
    params,
    original,
    analog,
    samples,
    levels,
    quantized,
    codes,
    bits: tx,
    line,
    receivedLevels,
    receivedValues,
    analogErr: mean(samples.map((x, i) => Math.abs((final[(i * POINTS) / rate] as number) - x))),
    digitalErr: mean(samples.map((x, i) => Math.abs((receivedValues[i] as number) - x))),
  };
}

// Bütün parçalarda ters okunan bit sayısı ve yanlış seviyeye düşen örnekler.
export const flipCount = (r: AnalogRun) => r.line.reduce((s, l) => s + l.flipped.length, 0);
export const wrongSamples = (r: AnalogRun) => r.receivedLevels.flatMap((k, i) => (k !== r.levels[i] ? [i] : []));

export type Stage = 'kurulum' | 'ornekleme' | 'nicemleme' | 'kodlama' | 'hat1' | 'hat2' | 'hat3' | 'karsilastir';
export const STAGES: readonly Stage[] = ['kurulum', 'ornekleme', 'nicemleme', 'kodlama', 'hat1', 'hat2', 'hat3', 'karsilastir'];
export const STEP_MS = 2200;

const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export function lesson() {
  return { run: simulate(ANALOG_DEFAULT), timeline: clockTimeline(STAGES) };
}

// Bir anda sahnede görünenler. seg, sinyalin bulunduğu hat parçasıdır, 1'den başlar; segAt parçanın ne kadarının
// çizildiği. Parça bitince analog grafik o parçanın yükselteç çıkışını, sayısal grafik tekrarlayıcıyı gösterir.
export interface AnalogFrame {
  readonly stage: Stage;
  readonly sampled: number;
  readonly quantized: number;
  readonly coded: number;
  readonly seg: number;
  readonly segAt: number;
  readonly compared: number;
}

const up = (x: number) => Math.max(0, Math.ceil(x - 1e-9));

export function frameAt(run: AnalogRun, now: number): AnalogFrame {
  const step = now <= 0 ? 0 : Math.min(Math.ceil(now), STAGES.length - 1);
  const p = now <= 0 ? 1 : Math.min(1, now - (step - 1));
  const stage = STAGES[step] as Stage;
  const n = run.samples.length;
  const at = STAGES.indexOf(stage);
  const part = (s: Stage, value: number, total: number) => (STAGES.indexOf(s) < at ? total : s === stage ? value : 0);
  const seg = stage === 'hat1' ? 1 : stage === 'hat2' ? 2 : stage === 'hat3' ? 3 : at > STAGES.indexOf('hat3') ? 3 : 0;
  return {
    stage,
    sampled: part('ornekleme', up(p * n), n),
    quantized: part('nicemleme', up(p * n), n),
    coded: part('kodlama', up(p * n), n),
    seg,
    segAt: stage.startsWith('hat') ? p : seg > 0 ? 1 : 0,
    compared: part('karsilastir', up(p * n), n),
  };
}

// Ölçüm tablosu: her örneğin zamanı, gerilimi, seviyesi, kodu ve iki yolun sonundaki değeri; mV.
export interface MeasureRow {
  readonly i: number;
  readonly us: number;
  readonly mv: number;
  readonly level: number | null;
  readonly code: string | null;
  readonly digital: number | null;
  readonly analog: number | null;
}
export function measureRows(run: AnalogRun, f: AnalogFrame): MeasureRow[] {
  const final = run.analog[SEGMENTS] as number[];
  return run.samples.slice(0, f.sampled).map((x, i) => ({
    i: i + 1,
    // Örnekler arası 1000/rate µs; 16 kHz'te 62,5 µs olduğu için yuvarlanmaz, dile göre biçimlenir.
    us: (i * 1000) / run.params.rate,
    mv: Math.round(x * 1000),
    level: i < f.quantized ? (run.levels[i] as number) : null,
    code: i < f.coded ? (run.codes[i] as string) : null,
    digital: i < f.compared ? Math.round((run.receivedValues[i] as number) * 1000) : null,
    analog: i < f.compared ? Math.round((final[(i * POINTS) / run.params.rate] as number) * 1000) : null,
  }));
}

// Deneyin adım metinleri. Anahtarlar src/i18n/analog-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });

function stageText(r: AnalogRun, stage: Stage): LabText {
  const { bits, rate, noise } = r.params;
  const L = levelCount(bits);
  switch (stage) {
    case 'kurulum':
      return { title: part('b-basla'), body: [part('basla'), part(`basla-${noise}`)] };
    case 'ornekleme':
      return { title: part('b-ornek'), body: [part('ornek', { khz: rate, n: rate }), part(rate < 2 * TONES[1] ? 'ornek-az' : 'ornek-yeter', { khz: rate })] };
    case 'nicemleme':
      return { title: part('b-nicem'), body: [part('nicem', { bits, levels: L, step: stepMv(bits), half: stepMv(bits) / 2 })] };
    case 'kodlama':
      return { title: part('b-kod'), body: [part('kod', { bits, list: r.codes.join('|'), n: rate, total: rate * bits, kbps: rate * bits, khz: rate }), part('kod-telefon')] };
    case 'hat1':
    case 'hat2':
    case 'hat3': {
      const s = Number(stage.slice(3));
      const l = r.line[s - 1] as LineSegment;
      const body = [part(s === 1 ? 'hat-analog-ilk' : 'hat-analog', { s }), part(s === SEGMENTS ? 'hat-sayisal-son' : 'hat-sayisal', { s })];
      if (l.flipped.length === 1) body.push(part('hat-bozuldu-tek', { s }));
      else if (l.flipped.length > 1) body.push(part('hat-bozuldu', { s, count: l.flipped.length }));
      return { title: part(s === SEGMENTS ? 'b-hat-son' : 'b-hat', { s }), body };
    }
    case 'karsilastir': {
      const wrong = wrongSamples(r);
      // Ters okunan bit yanlış seviyeye düşen bir örnek bıraktıysa sayısal yolun hatası yalnız yuvarlamadan gelmez.
      const body = [part('karsi', { d: r.digitalErr, a: r.analogErr }), part(wrong.length > 0 ? 'karsi-neden-bit' : 'karsi-neden')];
      if (wrong.length > 0) body.push(part('karsi-bit', { count: flipCount(r), list: wrong.map((i) => i + 1).join('|') }));
      body.push(part(r.digitalErr <= r.analogErr ? 'karsi-sayisal' : 'karsi-analog'));
      return { title: part('b-karsi'), body };
    }
  }
}

export interface AnalogLab {
  readonly run: AnalogRun;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

export function experiment(p: AnalogParams, prefix = 'deney-'): AnalogLab {
  const run = simulate(p);
  return { run, timeline: clockTimeline(STAGES.map((s) => `${prefix}${s}`)), texts: STAGES.map((s) => stageText(run, s)) };
}

// Sahnenin yerleşimi. Üstte iki yol: analog yolda mikrofon, iki yükselteç ve hoparlör; sayısal yolda ADC, iki
// tekrarlayıcı ve DAC. Uç cihazlar kutu, yükselteç ve tekrarlayıcı devre şemasındaki gibi üçgen. Altta iki grafik: analog
// yolda sinyal, sayısal yolda örnekler ya da hattaki bitler; en altta örneklerin kodları.
export type Node = 'mikrofon' | 'y1' | 'y2' | 'hoparlor' | 'adc' | 't1' | 't2' | 'dac';
export const ANALOG_NODES: readonly Node[] = ['mikrofon', 'y1', 'y2', 'hoparlor'];
export const DIGITAL_NODES: readonly Node[] = ['adc', 't1', 't2', 'dac'];
export const END_NODES: readonly Node[] = ['mikrofon', 'hoparlor', 'adc', 'dac'];

export interface AnalogLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Uç kutuların ve üçgenlerin x konumu, iki yolda aynı; yolların y konumu ve adlarının yüksekliği.
  readonly nodeX: readonly [number, number, number, number];
  readonly endBox: readonly [number, number];
  readonly tri: number;
  readonly analogY: number;
  readonly digitalY: number;
  readonly analogLabelY: number;
  readonly digitalLabelY: number;
  readonly left: number;
  readonly right: number;
  readonly plotA: readonly [number, number];
  readonly plotD: readonly [number, number];
  readonly plotALabelY: number;
  readonly plotDLabelY: number;
  readonly codeY: number;
}

export const ANALOG_WIDE: AnalogLayout = {
  width: 600,
  height: 430,
  font: 13,
  nodeX: [56, 236, 400, 544],
  endBox: [100, 30],
  tri: 30,
  analogLabelY: 16,
  analogY: 42,
  digitalLabelY: 82,
  digitalY: 108,
  left: 44,
  right: 592,
  plotALabelY: 152,
  plotA: [160, 262],
  plotDLabelY: 284,
  plotD: [292, 394],
  codeY: 412,
};

export const ANALOG_NARROW: AnalogLayout = {
  width: 400,
  height: 446,
  font: 12,
  nodeX: [42, 156, 248, 356],
  endBox: [76, 30],
  tri: 26,
  analogLabelY: 14,
  analogY: 40,
  digitalLabelY: 82,
  digitalY: 108,
  left: 40,
  right: 394,
  plotALabelY: 150,
  plotA: [158, 260],
  plotDLabelY: 282,
  plotD: [290, 392],
  codeY: 410,
};

export const nodeIndex = (n: Node) => Math.max(ANALOG_NODES.indexOf(n), DIGITAL_NODES.indexOf(n));
export const nodeY = (l: AnalogLayout, n: Node) => (ANALOG_NODES.includes(n) ? l.analogY : l.digitalY);
// Düğümün sol ve sağ kenarı: uç kutular kutu genişliğinde, üçgenler kendi boyunda.
export function nodeEdges(l: AnalogLayout, n: Node): readonly [number, number] {
  const x = l.nodeX[nodeIndex(n)] as number;
  const half = END_NODES.includes(n) ? l.endBox[0] / 2 : l.tri / 2;
  return [x - half, x + half];
}
// s. hat parçası, 1'den başlar: önceki düğümün sağ kenarından sonrakinin sol kenarına.
export function segmentOf(l: AnalogLayout, row: 'analog' | 'sayisal', s: number): readonly [number, number] {
  const nodes = row === 'analog' ? ANALOG_NODES : DIGITAL_NODES;
  return [nodeEdges(l, nodes[s - 1] as Node)[1], nodeEdges(l, nodes[s] as Node)[0]];
}

// Grafiklerin gerilim ölçeği: analog grafik ±1,6 V, sayısal grafik ±1,2 V.
export const PLOT_A_V = 1.6;
export const PLOT_D_V = 1.2;
export const voltY = (band: readonly [number, number], range: number, v: number) => {
  const mid = (band[0] + band[1]) / 2;
  const half = (band[1] - band[0]) / 2;
  return mid - (Math.max(-range, Math.min(range, v)) / range) * half;
};
export const timeX = (l: AnalogLayout, t: number) => l.left + t * (l.right - l.left);
export const textWidth = (text: string, font: number, mono = false) => [...text].length * font * (mono ? 0.62 : 0.6);
// Kodlar yan yana sığmazsa iki sıraya dağılır: tek sıradakiler biraz aşağıda.
export const codeFont = (l: AnalogLayout) => l.font - 3;
export const codesStaggered = (l: AnalogLayout, rate: number, bits: number) =>
  textWidth('0'.repeat(bits), codeFont(l), true) + 4 > (l.right - l.left) / rate;
