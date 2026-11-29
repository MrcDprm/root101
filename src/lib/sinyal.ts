import type { Rect } from '@root101/cekirdek';
import type { Row } from './hesap/hatkodlama.ts';

// Sinyal sahnesinin ölçüleri. Masaüstünde satır adları solda, telefonda her satırın üstünde durur;
// böylece 16 bit telefonda da okunur genişlikte kalır.
export interface SignalLayout {
  readonly width: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  // Satır adı satırın üstündeyse ona ayrılan yükseklik; solda ise 0.
  readonly labelAbove: number;
  readonly bitsHeight: number;
  readonly waveHeight: number;
  readonly gap: number;
  readonly labelFont: number;
  readonly bitFont: number;
}

export const SIGNAL_WIDE: SignalLayout = { width: 680, left: 118, right: 664, top: 12, labelAbove: 0, bitsHeight: 32, waveHeight: 58, gap: 12, labelFont: 13, bitFont: 14 };
export const SIGNAL_NARROW: SignalLayout = { width: 350, left: 12, right: 338, top: 8, labelAbove: 18, bitsHeight: 30, waveHeight: 50, gap: 8, labelFont: 12, bitFont: 13 };

export const SIGNAL_ROWS = ['bitler', 'saat', 'nrz', 'nrzi', 'manchester'] as const;
export type SignalRow = 'bitler' | Row;

export const bitWidth = (l: SignalLayout, n: number): number => (l.right - l.left) / n;

// Satırın çizim alanı; ad, telefonda bu alanın üstünde, masaüstünde solundadır.
export function rowRect(l: SignalLayout, row: SignalRow): Rect {
  let y = l.top;
  for (const r of SIGNAL_ROWS) {
    const h = r === 'bitler' ? l.bitsHeight : l.waveHeight;
    y += l.labelAbove;
    if (r === row) return { x: l.left, y, width: l.right - l.left, height: h };
    y += h + l.gap;
  }
  throw new Error(`Satır yok: ${row}`);
}

export const signalHeight = (l: SignalLayout): number => {
  const last = rowRect(l, 'manchester');
  return last.y + last.height + l.top;
};

export function labelPosition(l: SignalLayout, row: SignalRow): { readonly x: number; readonly y: number } {
  const r = rowRect(l, row);
  return l.labelAbove > 0 ? { x: l.left, y: r.y - 5 } : { x: 12, y: r.y + r.height / 2 + l.labelFont * 0.35 };
}

// Dalga çizgisinin noktaları: yarım bit başına bir seviye, seviye değişince dikey kenar.
export function wavePoints(l: SignalLayout, row: SignalRow, values: readonly number[]): [number, number][] {
  const r = rowRect(l, row);
  const half = (l.right - l.left) / values.length;
  const y = (v: number) => (v ? r.y + 8 : r.y + r.height - 8);
  const first = values[0] ?? 0;
  const pts: [number, number][] = [[l.left, y(first)]];
  values.forEach((v, i) => {
    const x = l.left + i * half;
    // Seviye değişirse önce aynı x'te dikey kenar, sonra yarım bit boyunca yatay çizgi.
    if (i > 0 && values[i - 1] !== v) pts.push([x, y(v)]);
    pts.push([x + half, y(v)]);
  });
  return pts;
}

// Yazıların genişliği: satır adı Figtree, bit rakamı IBM Plex Mono.
export const labelWidth = (text: string, l: SignalLayout): number => text.length * l.labelFont * 0.58;
