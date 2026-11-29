import { rectPolygon, type Rect, type Shape } from '@root101/cekirdek';
import { ROUNDS, type Round } from './hesap/tikaniklik.ts';

// Grafik sahnesi: zamana bağlı çizgi grafiği. Yatay eksen tur, dikey eksen cwnd.
export interface ChartLayout {
  readonly width: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly tickFont: number;
  readonly labelFont: number;
  // Yatay eksende her kaç turda bir sayı yazılacağı; 1 ise her tur.
  readonly xEvery: number;
}

export const CHART_WIDE: ChartLayout = { width: 680, left: 52, right: 660, top: 40, bottom: 290, tickFont: 11, labelFont: 12, xEvery: 1 };
export const CHART_NARROW: ChartLayout = { width: 350, left: 34, right: 336, top: 40, bottom: 250, tickFont: 10.5, labelFont: 11, xEvery: 5 };

export function yMax(rounds: readonly Round[]): number {
  const top = Math.max(...rounds.map((r) => Math.max(r.cwnd, r.ssthresh)));
  return Math.ceil((top + 2) / 4) * 4;
}

export const yStep = (max: number): number => (max <= 16 ? 4 : max <= 32 ? 8 : 16);
export const xOf = (l: ChartLayout, round: number): number => l.left + ((round - 1) / (ROUNDS - 1)) * (l.right - l.left);
export const yOf = (l: ChartLayout, v: number, max: number): number => l.bottom - (v / max) * (l.bottom - l.top);

export const xTicks = (l: ChartLayout): number[] =>
  Array.from({ length: ROUNDS }, (_, i) => i + 1).filter((r) => l.xEvery === 1 || r === 1 || r % l.xEvery === 0);

export const textWidth = (text: string, font: number): number => text.length * font * 0.58;

// Kayıp olayının etiketi, iki tur arasındaki düşüşün üstünde, grafiğin üst kenarında.
export function eventLabel(l: ChartLayout, round: number, text: string): Rect {
  const w = textWidth(text, l.labelFont) + 12;
  const cx = (xOf(l, round) + xOf(l, round + 1)) / 2;
  const x = Math.min(Math.max(cx - w / 2, l.left), l.right - w);
  return { x, y: l.top - 30, width: w, height: l.labelFont + 8 };
}

// Altta iki satır: eksen adı sağda, açıklamalar solda. Açıklamalar sığmazsa alt satıra geçer.
export const SWATCH = 22;
export interface LegendItem {
  readonly id: string;
  readonly rect: Rect;
}

export function legendLayout(l: ChartLayout, labels: readonly { readonly id: string; readonly text: string }[]): LegendItem[] {
  const rowHeight = 22;
  let x = l.left;
  let y = l.bottom + 50;
  return labels.map((item) => {
    const w = SWATCH + 6 + textWidth(item.text, l.labelFont);
    if (x + w > l.right) {
      x = l.left;
      y += rowHeight;
    }
    const rect = { x, y, width: w, height: l.labelFont + 6 };
    x += w + 16;
    return { id: item.id, rect };
  });
}

export function axisTitleRect(l: ChartLayout, text: string): Rect {
  const w = textWidth(text, l.labelFont);
  return { x: l.right - w, y: l.bottom + 24, width: w, height: l.labelFont + 4 };
}

export const chartHeight = (legend: readonly LegendItem[]): number => Math.max(...legend.map((i) => i.rect.y + i.rect.height)) + 10;

// Çakışma testi için yazılar: olay etiketleri, eksen adı ve açıklamalar. Hepsi görüntünün içinde kalmalı.
export function chartTextShapes(l: ChartLayout, rounds: readonly Round[], labels: Readonly<Record<string, string>>, legend: readonly LegendItem[]): Shape[] {
  const shapes: Shape[] = rounds
    .filter((r) => r.event)
    .map((r) => ({ id: `olay-${r.round}`, parts: [rectPolygon(eventLabel(l, r.round, labels[r.event ?? ''] ?? ''))] }));
  shapes.push({ id: 'eksen', parts: [rectPolygon(axisTitleRect(l, labels.tur ?? ''))] });
  for (const item of legend) shapes.push({ id: `lejant-${item.id}`, parts: [rectPolygon(item.rect)] });
  return shapes;
}
