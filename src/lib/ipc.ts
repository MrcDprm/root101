import type { Step, Timeline } from '@root101/cekirdek';
import type { LabText, TextPart } from './deney.ts';

// Süreçler arası iletişim. İki sürecin belleği ayrıdır; veri göndermek için ya çekirdekten geçen bir boru ya da iki
// sürecin adres alanına eşlenmiş paylaşılan bellek kullanılır.
//
// Boru: yazıcının verisi önce çekirdeğin 64 KiB'lık arabelleğine, oradan okuyucunun belleğine kopyalanır. Arabellek
// dolunca write çağrısı bekler; okuyucu arabelleği boşaltınca yazıcı uyanır. Benzetimde yazma ve okuma sırayla olur.
// Paylaşılan bellek: yazıcı veriyi doğrudan ortak bölgeye yazar, çekirdek veri kopyalamaz. Okuyucunun yazma bitmeden
// okumaması için bir semafor kullanılır: okuyucu sem_wait ile bekler, yazıcı bitince sem_post ile onu uyandırır.
// Kilitsiz: aynı bölge semaforsuz kullanılır; okuyucu yazıcıyı beklemez ve yarısı yazılmış veriyi okur.

export const METHODS = ['boru', 'paylasilan', 'kilitsiz'] as const;
export type Method = (typeof METHODS)[number];
// Boyutlar KiB cinsindendir.
export const SIZES = [4, 64, 1024] as const;
export type Size = (typeof SIZES)[number];
export const PIPE_KIB = 64;
export const WRITER = 610;
export const READER = 611;
export const kib = (n: number) => (n >= 1024 && n % 1024 === 0 ? `${n / 1024} MiB` : `${n} KiB`);
// Aktarım sürerken sayı birim değiştirip titremesin diye hep KiB yazılır.
export const kibRunning = (n: number) => `${Math.round(n)} KiB`;

export interface Params {
  readonly method: Method;
  readonly size: Size;
}
export const ALL_PARAMS: readonly Params[] = METHODS.flatMap((method) => SIZES.map((size) => ({ method, size })));

// Aktarımın parçaları. Her parça zamanda bir birim sürer.
// yaz: yazıcı veriyi boruya ya da ortak bölgeye yazar. oku: okuyucu veriyi alır. sinyal: yazıcı sem_post çağırır.
export interface Segment {
  readonly kind: 'yaz' | 'oku' | 'sinyal';
  readonly kib: number;
}
export function segments(p: Params): Segment[] {
  if (p.method === 'boru') {
    const out: Segment[] = [];
    for (let left = p.size; left > 0; left -= PIPE_KIB) {
      const c = Math.min(PIPE_KIB, left);
      out.push({ kind: 'yaz', kib: c }, { kind: 'oku', kib: c });
    }
    return out;
  }
  if (p.method === 'paylasilan')
    return [
      { kind: 'yaz', kib: p.size },
      { kind: 'sinyal', kib: 0 },
      { kind: 'oku', kib: p.size },
    ];
  return [
    { kind: 'yaz', kib: p.size / 2 },
    { kind: 'oku', kib: p.size },
    { kind: 'yaz', kib: p.size / 2 },
  ];
}

export interface Transfer {
  // Çekirdeğin kopyaladığı veri, KiB.
  readonly copies: number;
  // Yazıcının arabellek dolu diye beklediği sayı.
  readonly blocks: number;
  // Okuyucunun read çağrısı sayısı; paylaşılan bellekte okuma doğrudan bellekten yapılır.
  readonly reads: number;
  // Okuyucunun aldığı yeni ve eski veri, KiB.
  readonly fresh: number;
  readonly stale: number;
}
export function transfer(p: Params): Transfer {
  if (p.method === 'boru') {
    const n = Math.ceil(p.size / PIPE_KIB);
    return { copies: 2 * p.size, blocks: n - 1, reads: n, fresh: p.size, stale: 0 };
  }
  if (p.method === 'paylasilan') return { copies: 0, blocks: 0, reads: 0, fresh: p.size, stale: 0 };
  return { copies: 0, blocks: 0, reads: 0, fresh: p.size / 2, stale: p.size / 2 };
}

export type Show = 'hazir' | 'aktarim';
export interface Stage {
  readonly id: string;
  readonly show: Show;
  readonly p: Params;
}
export const LESSON_STAGES: readonly Stage[] = [
  { id: 'kurulum', show: 'hazir', p: { method: 'boru', size: 4 } },
  { id: 'boru', show: 'aktarim', p: { method: 'boru', size: 4 } },
  { id: 'dolu', show: 'aktarim', p: { method: 'boru', size: 1024 } },
  { id: 'paylasilan', show: 'aktarim', p: { method: 'paylasilan', size: 1024 } },
  { id: 'kilitsiz', show: 'aktarim', p: { method: 'kilitsiz', size: 1024 } },
];
export const experimentStages = (p: Params): Stage[] => [
  { id: 'hazir', show: 'hazir', p },
  { id: 'aktarim', show: 'aktarim', p },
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

export type ProcState = 'hazir' | 'calisiyor' | 'bekliyor' | 'bitti';
export interface View {
  readonly writer: ProcState;
  readonly reader: ProcState;
  // Boru arabelleğindeki veri, KiB.
  readonly buffer: number;
  readonly semaphore: number;
  // Yazılan, okunan ve okunanın eski kısmı, KiB.
  readonly written: number;
  readonly read: number;
  readonly stale: number;
  readonly copies: number;
  readonly blocks: number;
  readonly done: boolean;
}

// Sahne o anda neyi gösterir. Parçalar sırayla oynar; içindeki parça o anki kesri kadar ilerlemiştir.
export function visible(stage: Stage, q: number): View {
  const p = stage.p;
  const segs = segments(p);
  if (stage.show === 'hazir')
    return { writer: 'hazir', reader: 'hazir', buffer: 0, semaphore: 0, written: 0, read: 0, stale: 0, copies: 0, blocks: 0, done: false };
  const u = q * segs.length;
  let buffer = 0;
  let semaphore = 0;
  let written = 0;
  let read = 0;
  let stale = 0;
  let copies = 0;
  let blocks = 0;
  let writer: ProcState = 'calisiyor';
  let reader: ProcState = 'calisiyor';
  const total = segs.filter((s) => s.kind === 'yaz').reduce((a, s) => a + s.kib, 0);
  segs.forEach((s, k) => {
    const r = clamp01(u - k);
    // İlk parça baştan geçerlidir; süreçlerin ilk durumu ondan gelir.
    if (r <= 0 && k > 0) return;
    const d = s.kib * r;
    const writeLeft = written + (s.kind === 'yaz' ? s.kib : 0) < total;
    if (s.kind === 'yaz') {
      written += d;
      if (p.method === 'boru') {
        buffer += d;
        copies += d;
      }
      // Boruda arabelleği dolduran parça bitince yazılacak veri kalmışsa yazıcı o anda beklemeye geçer.
      const full = p.method === 'boru' && r >= 1 && written < total;
      if (full) blocks++;
      writer = full ? 'bekliyor' : 'calisiyor';
      // Boruda ve semaforda okuyucu veri gelene kadar bekler; kilitsizde beklemez.
      reader = p.method === 'kilitsiz' ? (read > 0 ? 'bitti' : 'calisiyor') : 'bekliyor';
    } else if (s.kind === 'sinyal') {
      // sem_post parçanın ortasında olur: değer 1 olur ve bekleyen okuyucu uyanır.
      const posted = r >= 0.5;
      semaphore = posted ? 1 : 0;
      writer = posted ? 'bitti' : 'calisiyor';
      reader = posted ? 'calisiyor' : 'bekliyor';
    } else {
      // Okuma: kilitsizde okuyucu o ana kadar yazılmış kısmı yeni, kalanı eski veri olarak alır.
      read += d;
      if (p.method === 'kilitsiz') stale = Math.max(0, read - written);
      if (p.method === 'boru') {
        buffer -= d;
        copies += d;
        // Arabellek boşalırken yazılacak veri kalmışsa yazıcı beklemeyi sürdürür.
        writer = written < total ? 'bekliyor' : 'bitti';
      } else if (p.method === 'paylasilan') {
        semaphore = 0;
        writer = 'bitti';
      } else writer = writeLeft ? 'calisiyor' : 'bitti';
      reader = r >= 1 ? (read >= p.size ? 'bitti' : 'bekliyor') : 'calisiyor';
    }
  });
  const done = u >= segs.length - 1e-9;
  if (done) {
    writer = 'bitti';
    reader = 'bitti';
  }
  return { writer, reader, buffer, semaphore, written, read, stale, copies, blocks, done };
}

export type Box = readonly [number, number, number, number];
export interface IpcLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1. Üstte yazıcı, çekirdek ve okuyucu; ortada veri çubukları; altta sonuç.
  readonly writer: Box;
  readonly kernel: Box;
  readonly reader: Box;
  readonly data: Box;
  readonly result: Box;
  readonly label: number;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
}
export const IPC_WIDE: IpcLayout = {
  width: 600,
  height: 400,
  font: 13,
  writer: [14, 190, 14, 150],
  kernel: [202, 398, 14, 150],
  reader: [410, 586, 14, 150],
  data: [14, 586, 162, 300],
  result: [14, 586, 312, 372],
  label: 150,
  lineH: 24,
  pad: 12,
  footY: 390,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const IPC_NARROW: IpcLayout = {
  width: 400,
  height: 290,
  font: 11,
  writer: [8, 136, 8, 96],
  kernel: [142, 258, 8, 96],
  reader: [264, 392, 8, 96],
  data: [8, 392, 104, 196],
  result: [8, 392, 204, 256],
  label: 112,
  lineH: 17,
  pad: 8,
  footY: 280,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
export const rowY = (v: IpcLayout, box: Box, k: number) => box[2] + v.pad + v.font + k * v.lineH;
// Veri panelinde k. satırın çubuğu.
export const dataBar = (v: IpcLayout, k: number): Box => {
  const D = v.data;
  const y = rowY(v, D, k);
  return [D[0] + v.pad + v.label, D[1] - v.pad, y - v.font + 1, y + 4];
};
// Çekirdek kutusundaki boru arabelleği çubuğu.
export const pipeBar = (v: IpcLayout): Box => {
  const K = v.kernel;
  const y = rowY(v, K, 2);
  return [K[0] + v.pad, K[1] - v.pad, y - v.font + 1, y + 4];
};

// Deneyin adım metni; anahtarlar src/i18n/ipc-deney.ts'tedir.
const part = (key: string, vars?: Record<string, string | number>): TextPart => (vars ? { key, vars } : { key });
export function resultKey(p: Params): string {
  if (p.method !== 'boru') return p.method;
  return transfer(p).blocks === 0 ? 'boru-tek' : 'boru';
}
function stageText(stage: Stage): LabText {
  const tr = transfer(stage.p);
  const vars = { s: kib(stage.p.size), c: kib(tr.copies), b: tr.blocks, r: tr.reads, n: kib(tr.fresh), o: kib(tr.stale) };
  if (stage.show === 'hazir') return { title: part('b-hazir'), body: [part(`hazir-${stage.p.method}`, vars)] };
  return { title: part('b-aktarim'), body: [part(resultKey(stage.p), vars)] };
}

export interface IpcLab {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly texts: readonly LabText[];
}
export function experiment(p: Params, prefix = 'deney-'): IpcLab {
  const stages = experimentStages(p);
  return { p, stages, timeline: clockTimeline(stages.map((x) => `${prefix}${x.id}`)), texts: stages.map(stageText) };
}
