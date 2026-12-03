import type { StatePatch, Timeline } from '@root101/cekirdek';
import { flipBit, otherBit, parseBitPart, type InputEdit } from './duzenleme.ts';

// Çerçeveleme, bit doldurma: çerçevenin başı ve sonu 01111110 bayrağıyla işaretlenir. Verinin içinde aynı desen
// çıkmasın diye gönderen art arda beş 1'den sonra bir 0 ekler; alıcı beş 1'den sonra gelen 0'ı atar. HDLC ve PPP'nin
// bit düzeyindeki biçimi böyle çalışır.

export const FLAG = '01111110';
export const MIN_BITS = 4;
export const MAX_BITS = 24;

export type StuffError = 'format' | 'uzunluk';
export type Parsed = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: StuffError };

export function parseStuffInput(text: string): Parsed {
  const bits = text.replace(/\s+/g, '');
  if (bits === '' || !/^[01]+$/.test(bits)) return { ok: false, error: 'format' };
  if (bits.length < MIN_BITS || bits.length > MAX_BITS) return { ok: false, error: 'uzunluk' };
  return { ok: true, value: bits };
}

export interface Stuffed {
  readonly bits: string;
  // Eklenen 0'ların doldurulmuş dizideki konumları.
  readonly inserted: readonly number[];
}

export function stuff(data: string): Stuffed {
  let out = '';
  const inserted: number[] = [];
  let run = 0;
  for (const b of data) {
    out += b;
    run = b === '1' ? run + 1 : 0;
    if (run === 5) {
      inserted.push(out.length);
      out += '0';
      run = 0;
    }
  }
  return { bits: out, inserted };
}

// Alıcı: beş 1'den sonra gelen biti atar.
export function unstuff(bits: string): string {
  let out = '';
  let run = 0;
  let skip = false;
  for (const b of bits) {
    if (skip) {
      skip = false;
      run = 0;
      continue;
    }
    out += b;
    run = b === '1' ? run + 1 : 0;
    if (run === 5) skip = true;
  }
  return out;
}

export const STUFF_STEP_IDS = ['veri', 'ekleme', 'dolgusuz', 'bayrak', 'alici'] as const;

const marks = (length: number, at: readonly number[], mark: string, run = -1) =>
  Array.from({ length }, (_, i) => (at.includes(i) ? mark : run >= 0 && i >= run - 5 && i < run ? 'h' : '.')).join('');

export function stuffTimeline(data: string): Timeline {
  const { bits, inserted } = stuff(data);
  const received = unstuff(bits);
  const frame = FLAG + bits + FLAG;
  const steps: { id: string; duration?: number; patch: StatePatch }[] = [
    {
      id: 'veri',
      patch: {
        duzen: { kind: 'bitlayout', group: 0 },
        'satir-veri': { kind: 'bits', key: 'veri', bits: data, value: `${data.length} bit`, order: 0 },
        degerler: { kind: 'vars', veri: data, uzunluk: data.length, sira: 0, eklenen: inserted.length, dolgulu: bits, toplam: frame.length, alinan: received },
      },
    },
  ];
  if (inserted.length === 0) {
    steps.push({ id: 'dolgusuz', patch: { 'satir-dolgulu': { kind: 'bits', key: 'dolgulu', bits, value: `${bits.length} bit`, order: 2 } } });
  }
  inserted.forEach((pos, k) => {
    // Bu ana kadar eklenen 0'lar ve az önce sayılan beş 1 işaretlenir.
    const partial = stuff(data);
    const shown = partial.bits.slice(0, pos + 1);
    steps.push({
      id: `ekleme-${k + 1}`,
      duration: 900,
      patch: {
        'satir-dolgulu': { kind: 'bits', key: 'dolgulu', bits: shown, value: `${shown.length} bit`, marks: marks(shown.length, inserted.slice(0, k + 1), 'k', pos), order: 2 },
        degerler: { sira: k + 1 },
      },
    });
  });
  steps.push(
    {
      id: 'bayrak',
      duration: 900,
      patch: {
        'satir-dolgulu': { bits, value: `${bits.length} bit`, marks: marks(bits.length, inserted, 'k') },
        'satir-bas': { kind: 'bits', key: 'bas', bits: FLAG, value: '0x7e', marks: 'c'.repeat(8), order: 1 },
        'satir-son': { kind: 'bits', key: 'son', bits: FLAG, value: '0x7e', marks: 'c'.repeat(8), order: 3 },
        formul: { kind: 'formula', text: `8 + ${bits.length} + 8 = ${frame.length} bit` },
      },
    },
    {
      id: 'alici',
      duration: 900,
      patch: {
        'satir-dolgulu': { marks: marks(bits.length, inserted, 'x') },
        'satir-alinan': { kind: 'bits', key: 'alinan', bits: received, value: `${received.length} bit`, order: 4 },
      },
    },
  );
  return { initial: {}, steps };
}

// Sahneden değiştirme: verinin, doldurulmuş dizinin ya da alıcının bulduğu verinin bir bitine tıklayınca
// o veri biti çevrilir. Gönderenin eklediği 0'lar ve bayraklar veriden gelmez, değiştirilemez.
export function stuffEdits(text: string, part: string): InputEdit[] {
  const parsed = parseStuffInput(text);
  const p = parseBitPart(part);
  if (!parsed.ok || !p) return [];
  const data = parsed.value;
  let index = p.index;
  if (p.row === 'dolgulu') {
    const { inserted } = stuff(data);
    if (inserted.includes(index)) return [];
    index -= inserted.filter((at) => at < index).length;
  } else if (p.row !== 'veri' && p.row !== 'alinan') return [];
  const b = data[index];
  return b === undefined ? [] : [{ label: { key: 'cevir', vars: { yeni: otherBit(b) } }, input: flipBit(data, index), focus: 'veri' }];
}
