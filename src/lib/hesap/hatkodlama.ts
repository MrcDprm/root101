import type { SceneState, StatePatch, Timeline } from '@root101/cekirdek';
import { flipBit, type InputEdit } from './duzenleme.ts';

// Hat kodlama: aynı bitler kabloya üç farklı sinyalle çıkar.
// Her bit iki yarıya bölünür; sinyalin seviyesi yarım bit başına 1 yüksek, 0 düşüktür.
//   NRZ-L:      1 yüksek, 0 düşük; bit boyunca seviye değişmez.
//   NRZI:       1 gelince seviye değişir, 0 gelince aynı kalır. Başta seviye düşüktür.
//   Manchester: her bitin ortasında geçiş vardır. IEEE 802.3 kuralı: 0 yüksekten düşüğe, 1 düşükten yükseğe.
//   Saat:       her bitin ilk yarısı yüksek, ikinci yarısı düşük; karşılaştırma için.

export const CODES = ['nrz', 'nrzi', 'manchester'] as const;
export type Code = (typeof CODES)[number];
export type Row = 'saat' | Code;

export const MIN_BITS = 4;
export const MAX_BITS = 16;

export type LineError = 'format' | 'uzunluk';
export type Parsed = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: LineError };

// Boşluklar yok sayılır: 0100 1110 ile 01001110 aynıdır.
export function parseBits(text: string): Parsed {
  const bits = text.replace(/\s+/g, '');
  if (!/^[01]*$/.test(bits) || bits === '') return { ok: false, error: 'format' };
  if (bits.length < MIN_BITS || bits.length > MAX_BITS) return { ok: false, error: 'uzunluk' };
  return { ok: true, value: bits };
}

export function levels(row: Row, bits: string): number[] {
  const out: number[] = [];
  let level = 0;
  for (const b of bits) {
    if (row === 'saat') out.push(1, 0);
    else if (row === 'nrz') out.push(Number(b), Number(b));
    else if (row === 'manchester') out.push(...(b === '1' ? [0, 1] : [1, 0]));
    else {
      if (b === '1') level = 1 - level;
      out.push(level, level);
    }
  }
  return out;
}

// Seviyenin değiştiği yerlerin sayısı. NRZI'de ilk bitten önceki başlangıç seviyesi de sayılır.
export function transitions(row: Row, bits: string): number {
  const l = levels(row, bits);
  let n = row === 'nrzi' && l[0] === 1 ? 1 : 0;
  for (let i = 1; i < l.length; i++) if (l[i] !== l[i - 1]) n++;
  return n;
}

// Sinyalin hiç değişmediği en uzun bölüm, bit süresi cinsinden.
export function longestFlat(row: Row, bits: string): number {
  const l = levels(row, bits);
  let best = 0;
  let run = 0;
  l.forEach((v, i) => {
    run = i > 0 && v === l[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best / 2;
}

// Alıcının çözmesi: Manchester'da bitin ortasındaki geçişin yönü, NRZI'de bit başında geçiş olup olmadığı.
export function decode(row: Code, l: readonly number[]): string {
  let out = '';
  let prev = 0;
  for (let i = 0; i < l.length; i += 2) {
    const a = l[i] ?? 0;
    const b = l[i + 1] ?? 0;
    if (row === 'nrz') out += String(a);
    else if (row === 'manchester') out += a < b ? '1' : '0';
    else out += a !== prev ? '1' : '0';
    prev = b;
  }
  return out;
}

// Aynı bitin art arda geldiği en uzun dizi; NRZ-L bu süre boyunca hiç geçiş yapmaz.
export function longestRun(bits: string): { readonly bit: string; readonly start: number; readonly length: number } {
  let best = { bit: bits[0] ?? '0', start: 0, length: 0 };
  let start = 0;
  for (let i = 1; i <= bits.length; i++) {
    if (i === bits.length || bits[i] !== bits[start]) {
      if (i - start > best.length) best = { bit: bits[start] ?? '0', start, length: i - start };
      start = i;
    }
  }
  return best;
}

export const LINE_STEP_IDS = ['bitler', 'nrz', 'nrz-sorun', 'nrzi', 'manchester', 'saat'] as const;

export interface SignalView {
  readonly bits: string;
  readonly waves: Readonly<Record<Row, number>>;
  readonly run: { readonly row: Row; readonly from: number; readonly to: number } | null;
}

export function signalOf(frame: SceneState): SignalView | null {
  const all = Object.values(frame);
  const s = all.find((e) => e.kind === 'signal');
  if (!s || typeof s.bits !== 'string') return null;
  const waves = { saat: 0, nrz: 0, nrzi: 0, manchester: 0 } as Record<Row, number>;
  for (const e of all) if (e.kind === 'wave' && typeof e.row === 'string' && e.row in waves) waves[e.row as Row] = Number(e.t ?? 0);
  const r = all.find((e) => e.kind === 'run' && Number(e.opacity ?? 1) >= 0.5);
  const run = r ? { row: String(r.row) as Row, from: Number(r.from), to: Number(r.to) } : null;
  return { bits: s.bits, waves, run };
}

export function lineTimeline(bits: string): Timeline {
  const run = longestRun(bits);
  const nrziRunZeros = (() => {
    let best = 0;
    let cur = 0;
    for (const b of bits) {
      cur = b === '0' ? cur + 1 : 0;
      best = Math.max(best, cur);
    }
    return best;
  })();
  const count = Object.fromEntries((['nrz', 'nrzi', 'manchester'] as const).map((c) => [c, transitions(c, bits)])) as Record<Code, number>;
  const flat = Object.fromEntries((['nrz', 'nrzi', 'manchester'] as const).map((c) => [c, longestFlat(c, bits)])) as Record<Code, number>;
  const rows: string[][] = [];
  const table = (code: Code, name: string) => {
    rows.push([name, String(count[code]), String(flat[code])]);
    return { kind: 'table', json: JSON.stringify({ header: ['kodlama', 'gecis', 'duz'], rows }) };
  };
  const wave = (row: Row, t: number) => ({ kind: 'wave', row, t });
  const vars = {
    kind: 'vars',
    bitler: bits,
    n: bits.length,
    uzun: run.length,
    uzunBit: run.bit,
    bas: run.start + 1,
    son: run.start + run.length,
    nrzGecis: count.nrz,
    nrziGecis: count.nrzi,
    manGecis: count.manchester,
    sifirlar: nrziRunZeros,
    nrziDuz: flat.nrzi,
  };
  // Bütün dalgalar başta boştur; her dalga kendi adımının geçişi boyunca soldan sağa çizilir.
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    { id: 'bitler', patch: { 'dalga-saat': { t: 1 }, degerler: vars } },
    { id: 'nrz', duration: 1600, patch: { 'dalga-nrz': { t: 1 } } },
    {
      id: 'nrz-sorun',
      patch: { vurgu: { kind: 'run', row: 'nrz', from: run.start, to: run.start + run.length - 1 }, tablo: table('nrz', 'NRZ-L') },
    },
    { id: 'nrzi', duration: 1600, patch: { vurgu: null, 'dalga-nrzi': { t: 1 }, tablo: table('nrzi', 'NRZI') } },
    { id: 'manchester', duration: 1600, patch: { 'dalga-manchester': { t: 1 }, tablo: table('manchester', 'Manchester') } },
    { id: 'saat', patch: { formul: { kind: 'formula', text: '10BASE-T: 10 Mbit/s × 2 = 20 Mbaud' } } },
  ];
  const initial: SceneState = {
    sinyal: { kind: 'signal', bits },
    ...Object.fromEntries((['saat', ...CODES] as const).map((r) => [`dalga-${r}`, wave(r, 0)])),
  };
  return { initial, steps };
}

// --- Sahneden değiştirme, karar kaydı 002 ---

// Sinyalin üstündeki bir bite tıklanınca bit çevrilir. Üç kodlama da aynı bitlerden çizildiği için oynatıcı ilk
// sinyalden, NRZ-L'den başlar. Parça kimliği sahnedeki bit-3 gibi yazılır.
export function lineEdits(input: string, part: string): InputEdit[] {
  const parsed = parseBits(input);
  const m = /^bit-(\d{1,2})$/.exec(part);
  if (!parsed.ok || !m) return [];
  const i = Number(m[1]);
  if (i >= parsed.value.length) return [];
  const next = flipBit(parsed.value, i);
  return [{ label: { key: 'cevir', vars: { yeni: next[i] ?? '' } }, input: next, focus: 'nrz' }];
}
