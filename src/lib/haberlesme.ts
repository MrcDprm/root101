import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Haberleşme modeli: kaynak bir mesaj verir, verici karakterleri ASCII bitlerine ve bitleri gerilime çevirir, kanal
// sinyale gürültü ekler, alıcı her bitin ortasında gerilimi ölçüp eşikle karşılaştırır, hedef çözülen mesajı alır.
// Gürültü rastgele görünür ama tohumu mesajdan gelir; aynı ayar her açılışta aynı sinyali verir.

export type Noise = 'yok' | 'zayif' | 'guclu' | 'parazit';
export const NOISES: readonly Noise[] = ['yok', 'zayif', 'guclu', 'parazit'];

export interface HaberParams {
  readonly message: string;
  readonly noise: Noise;
}

export const HABER_DEFAULT: HaberParams = { message: 'OK', noise: 'zayif' };
export const sameParams = (a: HaberParams, b: HaberParams) => a.message === b.message && a.noise === b.noise;

// Protokol: karakter başına 8 bit, en anlamlı bit önce; 1 için +5 V, 0 için -5 V; her bit 1 ms.
export const LEVEL = 5;
export const BIT_MS = 1;
// Gürültünün en büyük genliği, volt. Parazit, zayıf gürültünün üstüne tek bir bite binen kısa bir darbedir.
export const NOISE_AMP: Readonly<Record<Noise, number>> = { yok: 0, zayif: 1.5, guclu: 7, parazit: 1.5 };
export const BURST = 9;
// Sinyal her bit için SUB noktayla çizilir; alıcı ortadaki noktayı ölçer.
export const SUB = 9;
export const MID = 4;
// Çizimin gerilim aralığı: en güçlü gürültü de bu aralıkta kalır.
export const PLOT_V = 12;

export const MAX_CHARS = 4;
export type MessageError = 'bos' | 'uzun' | 'ascii' | 'harf';
export const MESSAGE_ERRORS: readonly MessageError[] = ['bos', 'uzun', 'ascii', 'harf'];

// Deneyde mesaj 1-4 İngilizce harf ya da rakamdır. Türkçe harfler ASCII'de yoktur; ayrı bir hata mesajı alır.
export function checkMessage(m: string): { readonly ok: true } | { readonly ok: false; readonly code: MessageError; readonly char?: string } {
  const chars = [...m];
  if (chars.length === 0) return { ok: false, code: 'bos' };
  if (chars.length > MAX_CHARS) return { ok: false, code: 'uzun' };
  const foreign = chars.find((c) => (c.codePointAt(0) as number) > 0x7e || (c.codePointAt(0) as number) < 0x20);
  if (foreign) return { ok: false, code: 'ascii', char: foreign };
  const other = chars.find((c) => !/^[A-Za-z0-9]$/.test(c));
  if (other) return { ok: false, code: 'harf', char: other };
  return { ok: true };
}

export type Bit = 0 | 1;

export interface Transmission {
  readonly params: HaberParams;
  // Karakterlerin ASCII kodları ve gönderilen bitler, en anlamlı bit önce.
  readonly codes: readonly number[];
  readonly bits: readonly Bit[];
  // Alıcının girişindeki gerilim: her bit için SUB nokta.
  readonly samples: readonly number[];
  // Her bitin ortasında ölçülen gerilim ve okunan bit.
  readonly measured: readonly number[];
  readonly received: readonly Bit[];
  readonly receivedCodes: readonly number[];
  // Ters okunan bitlerin sırası, 0'dan başlar.
  readonly errors: readonly number[];
  // Parazitin bindiği bit; yoksa null.
  readonly burst: number | null;
}

// FNV-1a ile metinden tohum, mulberry32 ile tohumdan sayı dizisi.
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

export const levelOf = (b: Bit) => (b === 1 ? LEVEL : -LEVEL);

export function transmit(params: HaberParams): Transmission {
  const codes = [...params.message].map((c) => c.charCodeAt(0));
  const bits = codes.flatMap((code) => [7, 6, 5, 4, 3, 2, 1, 0].map((k) => ((code >> k) & 1) as Bit));
  // Parazitli kanalın arka plandaki gürültüsü zayıf kanalınkiyle aynıdır; fark yalnız darbedir.
  const next = random(seedOf(`${params.message}|${params.noise === 'parazit' ? 'zayif' : params.noise}`));
  const amp = NOISE_AMP[params.noise];
  // Parazit son karakterin son bitine biner ve onu eşiğin öbür yanına iter.
  const burst = params.noise === 'parazit' && bits.length > 0 ? bits.length - 1 : null;
  const samples = bits.flatMap((b, i) =>
    Array.from({ length: SUB }, (_, j) => {
      const noise = (next() * 2 - 1) * amp;
      const hit = i === burst && j >= MID - 2 && j <= MID + 2 ? -Math.sign(levelOf(b)) * BURST : 0;
      return round2(levelOf(b) + noise + hit);
    }),
  );
  const measured = bits.map((_, i) => samples[i * SUB + MID] as number);
  const received = measured.map((v): Bit => (v > 0 ? 1 : 0));
  const receivedCodes = codes.map((_, c) => received.slice(c * 8, c * 8 + 8).reduce<number>((n, b) => n * 2 + b, 0));
  const errors = bits.flatMap((b, i) => (received[i] !== b ? [i] : []));
  return { params, codes, bits, samples, measured, received, receivedCodes, errors, burst };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

// Ekranda karakter: xxd gibi, yazdırılamayan bayt nokta olur.
export const shown = (code: number) => (code >= 0x20 && code < 0x7f ? String.fromCharCode(code) : '.');
export const hex = (code: number) => `0x${code.toString(16).toUpperCase().padStart(2, '0')}`;
export const byteBits = (code: number) => code.toString(2).padStart(8, '0');
export const receivedText = (tx: Transmission) => tx.receivedCodes.map(shown).join('');

// Ders ve deney aynı aşamalardan geçer; derste son adım aynı mesajı parazitli kanaldan bir kez daha gönderir.
export type Stage = 'kurulum' | 'mesaj' | 'kodlama' | 'sinyal' | 'kanal' | 'ornekleme' | 'cozme' | 'tekrar';
export const STAGES: readonly Stage[] = ['kurulum', 'mesaj', 'kodlama', 'sinyal', 'kanal', 'ornekleme', 'cozme'];

export interface HaberRun {
  readonly txs: readonly Transmission[];
  readonly steps: readonly { readonly stage: Stage; readonly tx: number }[];
}

export const LESSON_STEPS = ['kurulum', 'mesaj', 'kodlama', 'sinyal', 'kanal', 'ornekleme', 'cozme', 'parazit'] as const;
export const STEP_MS = 2200;

const clockTimeline = (ids: readonly string[]): Timeline => ({
  initial: { saat: { kind: 'clock', now: 0 } },
  steps: ids.map((id, i): Step => ({ id, ...(i > 0 ? { duration: STEP_MS } : {}), patch: { saat: { now: i } } })),
});

export function lesson() {
  const run: HaberRun = {
    txs: [transmit(HABER_DEFAULT), transmit({ ...HABER_DEFAULT, noise: 'parazit' })],
    steps: [...STAGES.map((stage) => ({ stage, tx: 0 })), { stage: 'tekrar' as const, tx: 1 }],
  };
  return { run, timeline: clockTimeline(LESSON_STEPS) };
}

// Saatte hangi adımın oynadığı: adım k, saatte k - 1 ile k arasında oynar; ilk adım hareketsizdir.
export function stepAt(now: number): { readonly step: number; readonly progress: number } {
  if (now <= 0) return { step: 0, progress: 1 };
  const step = Math.ceil(now);
  return { step, progress: now - (step - 1) };
}

// Bir anda sahnede görünenler. Sayılar bit ya da karakter sayısıdır; eğriler bit biriminde ne kadar çizildiğini söyler.
export interface HaberFrame {
  readonly tx: Transmission;
  readonly stage: Stage;
  // Kaynaktan vericiye giden mesaj ve kanaldaki sinyal; yolun 0 ile 1 arası yeri, yolda değilse null.
  readonly messageAt: number | null;
  readonly signalAt: number | null;
  readonly bitsShown: number;
  readonly cleanTo: number;
  readonly noisyTo: number;
  readonly sampled: number;
  readonly decoded: number;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
// Yukarı yuvarlama; kayan nokta artığı bir sonraki sayıya atlatmaz, sonuç -0 da olmaz.
const up = (x: number) => Math.max(0, Math.ceil(x - 1e-9));

export function frameAt(run: HaberRun, now: number): HaberFrame {
  const { step, progress } = stepAt(now);
  const s = run.steps[Math.min(step, run.steps.length - 1)] as HaberRun['steps'][number];
  const p = step >= run.steps.length ? 1 : progress;
  const tx = run.txs[s.tx] as Transmission;
  const n = tx.bits.length;
  const chars = tx.codes.length;
  const full: HaberFrame = { tx, stage: s.stage, messageAt: null, signalAt: null, bitsShown: n, cleanTo: n, noisyTo: n, sampled: n, decoded: chars };
  if (s.stage === 'tekrar') {
    // Parazitli gönderim tek adımda: bitler ve verici çıkışı hazır, sinyal kanaldan geçer, alıcı ölçer ve çözer.
    const sig = clamp(p / 0.45);
    return {
      ...full,
      signalAt: sig < 1 ? sig : null,
      noisyTo: sig * n,
      sampled: Math.floor(clamp((p - 0.45) / 0.35) * n + 1e-9),
      decoded: up(clamp((p - 0.8) / 0.2) * chars),
    };
  }
  const order = STAGES.indexOf(s.stage);
  const done = (stage: Stage) => STAGES.indexOf(stage) < order;
  const part = (stage: Stage, value: number, total: number) => (done(stage) ? total : stage === s.stage ? value : 0);
  return {
    tx,
    stage: s.stage,
    messageAt: s.stage === 'mesaj' && p < 1 ? p : null,
    signalAt: s.stage === 'kanal' && p < 1 ? p : null,
    bitsShown: part('kodlama', Math.min(n, up(p * chars) * 8), n),
    cleanTo: part('sinyal', p * n, n),
    noisyTo: part('kanal', p * n, n),
    sampled: part('ornekleme', Math.floor(p * n + 1e-9), n),
    decoded: part('cozme', up(p * chars), chars),
  };
}

// Terminal: vericide mesajın bitlerini, alıcıda çözülen baytları xxd -b gösterir. xxd her satıra altı bayt yazar ve
// karakter sütununu 66. konuma hizalar.
export const xxdLine = (codes: readonly number[]) => `${`00000000: ${codes.map(byteBits).join(' ')}`.padEnd(65)}${codes.map(shown).join('')}`;

export function senderLines(f: HaberFrame): string[] {
  const lines = [`$ printf '${f.tx.params.message}' | xxd -b`];
  if (f.bitsShown > 0) lines.push(xxdLine(f.tx.codes.slice(0, f.bitsShown / 8)));
  return lines;
}

export function receiverLines(f: HaberFrame): string[] {
  const lines = ['$ xxd -b gelen.bin'];
  if (f.decoded > 0) lines.push(xxdLine(f.tx.receivedCodes.slice(0, f.decoded)));
  return lines;
}

// Deneyin adım metinleri. Anahtarlar src/i18n/haberlesme-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });

function stageText(tx: Transmission, stage: Stage): LabText {
  const { message, noise } = tx.params;
  const n = tx.bits.length;
  const chars = tx.codes.length;
  switch (stage) {
    case 'kurulum':
      return { title: part('b-basla'), body: [part('basla'), part(`basla-${noise}`)] };
    case 'mesaj':
      return { title: part('b-mesaj'), body: [part(chars === 1 ? 'mesaj-tek' : 'mesaj', { msg: message, n: chars })] };
    case 'kodlama':
      return {
        title: part('b-kodlama'),
        body: [part('kodlama', { list: tx.codes.map((c) => `${shown(c)} = ${hex(c)} = ${byteBits(c)}`).join('|'), bits: n })],
      };
    case 'sinyal':
      return { title: part('b-sinyal'), body: [part('sinyal', { bits: n, ms: n * BIT_MS })] };
    case 'kanal':
      return { title: part(noise === 'yok' ? 'b-kanal-yok' : 'b-kanal'), body: [part(`kanal-${noise}`, { bit: (tx.burst ?? 0) + 1 })] };
    case 'ornekleme': {
      const body = [part('ornek')];
      if (tx.errors.length === 0) body.push(part('ornek-dogru', { bits: n }));
      else if (tx.errors.length === 1) body.push(part('ornek-hata-tek', { bit: (tx.errors[0] as number) + 1 }));
      else body.push(part('ornek-hata', { count: tx.errors.length, list: tx.errors.map((i) => i + 1).join('|') }));
      return { title: part('b-ornek'), body };
    }
    case 'cozme':
    case 'tekrar': {
      const got = receivedText(tx);
      const body = [part('cozme')];
      if (tx.errors.length === 0) body.push(part('cozme-dogru', { msg: message }));
      else {
        body.push(part('cozme-hata', { msg: message, got }));
        if (tx.receivedCodes.some((c) => shown(c) === '.')) body.push(part('cozme-nokta'));
      }
      return { title: part('b-cozme'), body };
    }
  }
}

export interface HaberLab {
  readonly run: HaberRun;
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}

export function experiment(p: HaberParams, prefix = 'deney-'): HaberLab {
  const tx = transmit(p);
  const run: HaberRun = { txs: [tx], steps: STAGES.map((stage) => ({ stage, tx: 0 })) };
  return { run, timeline: clockTimeline(STAGES.map((s) => `${prefix}${s}`)), texts: STAGES.map((s) => stageText(tx, s)) };
}

// Sahnenin yerleşimi. Üstte bileşen zinciri: kaynak, verici, kanal ve üstünde gürültü kaynağı, alıcı, hedef; altında
// verici ile alıcıyı bağlayan protokol çizgisi. Geniş ekranda zincir tek sıradır; dar ekranda kanal uzun ve kutular
// geniş kalsın diye kaynak vericinin, hedef alıcının üstündedir. Onun altında aynı bit ızgarasına hizalı satırlar: gönderilen karakterler
// ve bitler, verici çıkışı, alıcı girişi ve ölçümler, okunan bitler ve karakterler.
export type Box = 'kaynak' | 'verici' | 'alici' | 'hedef';
export const BOXES: readonly Box[] = ['kaynak', 'verici', 'alici', 'hedef'];
export type RowLabel = 'bitler' | 'gonderilen' | 'alinan' | 'okunan';
export const ROW_LABELS: readonly RowLabel[] = ['bitler', 'gonderilen', 'alinan', 'okunan'];

export type Point = readonly [number, number];
export interface HaberLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutuların ortası ve boyu. Verici ile alıcı aynı yüksekliktedir; kanal ikisinin arasındadır.
  readonly pos: Readonly<Record<Box, Point>>;
  readonly size: Readonly<Record<Box, Point>>;
  readonly noiseY: number;
  readonly noiseBox: readonly [number, number];
  readonly protoY: number;
  // Bit ızgarasının sol ve sağ kenarı; geniş ekranda satır adları solda, dar ekranda satırın üstünde.
  readonly left: number;
  readonly right: number;
  readonly labelAbove: boolean;
  readonly labelY: Readonly<Record<RowLabel, number>>;
  readonly sentCharsY: number;
  readonly bitsY: number;
  readonly clean: readonly [number, number];
  readonly noisy: readonly [number, number];
  readonly receivedY: number;
  readonly receivedCharsY: number;
}

export const HABER_WIDE: HaberLayout = {
  width: 600,
  height: 414,
  font: 13,
  pos: { kaynak: [62, 96], verici: [180, 96], alici: [420, 96], hedef: [538, 96] },
  size: { kaynak: [104, 56], verici: [104, 56], alici: [104, 56], hedef: [104, 56] },
  noiseY: 28,
  noiseBox: [124, 38],
  protoY: 146,
  left: 118,
  right: 586,
  labelAbove: false,
  labelY: { bitler: 194, gonderilen: 236, alinan: 320, okunan: 380 },
  sentCharsY: 176,
  bitsY: 194,
  clean: [210, 255],
  noisy: [272, 362],
  receivedY: 380,
  receivedCharsY: 400,
};

export const HABER_NARROW: HaberLayout = {
  width: 400,
  height: 446,
  font: 12,
  pos: { kaynak: [60, 32], verici: [60, 100], alici: [340, 100], hedef: [340, 32] },
  size: { kaynak: [96, 50], verici: [96, 40], alici: [96, 40], hedef: [96, 50] },
  noiseY: 40,
  noiseBox: [100, 38],
  protoY: 142,
  left: 38,
  right: 392,
  labelAbove: true,
  labelY: { bitler: 164, gonderilen: 216, alinan: 286, okunan: 402 },
  sentCharsY: 180,
  bitsY: 196,
  clean: [222, 267],
  noisy: [292, 382],
  receivedY: 418,
  receivedCharsY: 436,
};

// Kutunun kenarları.
export const boxRect = (l: HaberLayout, b: Box) => {
  const [x, y] = l.pos[b];
  const [w, h] = l.size[b];
  return { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
};
// Kanal: vericinin sağ kenarından alıcının sol kenarına, ikisinin ortasından geçen çizgi.
export const cableOf = (l: HaberLayout) => ({ x0: boxRect(l, 'verici').x1, x1: boxRect(l, 'alici').x0, y: l.pos.verici[1] });
// Kaynaktan vericiye ve alıcıdan hedefe giden okların uçları: kutular yan yanaysa yatay, üst üsteyse dikey.
export function arrowOf(l: HaberLayout, from: Box, to: Box): readonly [Point, Point] {
  const a = boxRect(l, from);
  const b = boxRect(l, to);
  if (l.pos[from][1] === l.pos[to][1]) {
    const y = l.pos[from][1];
    return a.x1 <= b.x0 ? [[a.x1, y], [b.x0, y]] : [[a.x0, y], [b.x1, y]];
  }
  const x = l.pos[from][0];
  return a.y1 <= b.y0 ? [[x, a.y1], [x, b.y0]] : [[x, a.y0], [x, b.y1]];
}

export const cellWidth = (l: HaberLayout, n: number) => (l.right - l.left) / Math.max(n, 1);
export const bitX = (l: HaberLayout, n: number, i: number) => l.left + (i + 0.5) * cellWidth(l, n);
// Gerilimin çizimdeki yüksekliği: iki çizimde de aynı ölçek, volt başına aynı piksel.
export const PX_PER_V = 45 / (2 * 6);
export const voltY = (band: readonly [number, number], v: number) => (band[0] + band[1]) / 2 - Math.max(-PLOT_V, Math.min(PLOT_V, v)) * PX_PER_V;
// Metin genişliği tahmini; testler yazıların kutulara sığdığını bununla denetler.
export const textWidth = (text: string, font: number, mono = false) => [...text].length * font * (mono ? 0.62 : 0.6);
