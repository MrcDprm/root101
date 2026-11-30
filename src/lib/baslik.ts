import type { Rect } from '@root101/cekirdek';
import { encodeFrame, LAYERS, type FrameSpec } from './cerceve.ts';
import { bytesToGroups, compressIpv6 } from './ipv6.ts';

// Başlık yapısı: bir protokol başlığının alanları, bit genişlikleriyle satır satır.
// Alanlar Wireshark panelinin kullandığı tanımdan gelir; değerler çerçevenin baytlarından okunur.
export interface HeaderCell {
  readonly id: string;
  readonly name: string;
  // Başlığın başından itibaren bit konumu ve genişliği.
  readonly start: number;
  readonly bits: number;
  readonly value: string;
  readonly tr: string;
  readonly en: string;
}

const bitsAt = (bytes: readonly number[], start: number, len: number): number => {
  let n = 0;
  for (let i = start; i < start + len; i++) n = n * 2 + (((bytes[i >> 3] ?? 0) >> (7 - (i & 7))) & 1);
  return n;
};

// Kutuda yazan değer: adresler alışılmış biçimde, onaltılık alanlar 0x ile, bayrak bitleri ikilik.
function cellValue(raw: number, format: string, bytes: number, bits: number, named: string | undefined, isPart: boolean): string {
  if (bits > 0) return raw.toString(2).padStart(bits, '0');
  if (isPart) return String(raw);
  if (format === 'ipv4') return [24, 16, 8, 0].map((s) => (raw >>> s) & 255).join('.');
  if (format === 'mac') return (raw.toString(16).padStart(12, '0').match(/../g) ?? []).join(':');
  if (format === 'hex') return `0x${raw.toString(16).padStart(bytes * 2, '0')}${named ? ` ${named}` : ''}`;
  return named ? `${raw} ${named}` : String(raw);
}

// Bir katmanın kutuları. Hesaplanan alanlar, örneğin Total Length, gerçek değerleriyle gelir.
export function headerCells(frame: FrameSpec, layer: number): HeaderCell[] {
  const spec = frame[layer];
  const def = spec && LAYERS[spec.layer];
  if (!spec || !def) throw new Error(`Başlık katmanı yok: ${layer}`);
  const { bytes, spans } = encodeFrame(frame);
  const layerStart = (spans.find((s) => s.layer === layer)?.start ?? 0) * 8;
  const cells: HeaderCell[] = [];
  let bit = 0;
  for (const f of def.fields) {
    const parts = f.parts ?? [{ key: f.key, short: f.short ?? f.name, bits: f.bytes * 8, tr: f.tr, en: f.en }];
    for (const p of parts) {
      // IPv6 adresi 128 bittir, tek bir sayıya sığmaz; baytlarından kısa yazımıyla okunur.
      if (f.format === 'ipv6') {
        const at = (layerStart + bit) / 8;
        cells.push({ id: p.key, name: p.short, start: bit, bits: p.bits, value: compressIpv6(bytesToGroups(bytes.slice(at, at + 16))), tr: p.tr, en: p.en });
        bit += p.bits;
        continue;
      }
      const raw = bitsAt(bytes, layerStart + bit, p.bits);
      if ('show' in p && p.show === 'hex') {
        cells.push({ id: p.key, name: p.short, start: bit, bits: p.bits, value: `0x${raw.toString(16)}`, tr: p.tr, en: p.en });
        bit += p.bits;
        continue;
      }
      const value = cellValue(raw, f.format, f.bytes, 'show' in p && p.show === 'bits' ? p.bits : 0, f.parts ? undefined : f.names?.[raw], !!f.parts);
      cells.push({ id: p.key, name: p.short, start: bit, bits: p.bits, value, tr: p.tr, en: p.en });
      bit += p.bits;
    }
  }
  return cells;
}

// Çizim ölçüleri. Masaüstünde satır 32 bit, telefonda 16 bit: kutular telefonda da okunur genişlikte kalır.
export interface HeaderLayout {
  readonly width: number;
  readonly perRow: number;
  readonly left: number;
  readonly top: number;
  readonly bitWidth: number;
  readonly rowHeight: number;
  readonly nameFont: number;
  readonly valueFont: number;
}

export const HEADER_WIDE: HeaderLayout = { width: 680, perRow: 32, left: 44, top: 30, bitWidth: 19, rowHeight: 46, nameFont: 11.5, valueFont: 13 };
export const HEADER_NARROW: HeaderLayout = { width: 350, perRow: 16, left: 34, top: 30, bitWidth: 19.5, rowHeight: 44, nameFont: 11, valueFont: 12.5 };

export interface CellBox {
  readonly id: string;
  readonly rect: Rect;
  // Bir alan satır sonuna taşarsa birden çok kutuya bölünür: değer en geniş kutuda yazılır, ad her kutuda.
  readonly showName: boolean;
  readonly showValue: boolean;
  // Yazıların taban çizgileri.
  readonly nameY: number;
  readonly valueY: number;
}

export function cellBoxes(cells: readonly HeaderCell[], l: HeaderLayout): CellBox[] {
  const boxes: CellBox[] = [];
  for (const c of cells) {
    const pieces: { row: number; col: number; bits: number }[] = [];
    let at = c.start;
    while (at < c.start + c.bits) {
      const row = Math.floor(at / l.perRow);
      const col = at % l.perRow;
      const bits = Math.min(c.start + c.bits - at, l.perRow - col);
      pieces.push({ row, col, bits });
      at += bits;
    }
    // Alan satırları baştan sona dolduruyorsa, örneğin telefonda 32 bitlik bir adres iki satırı, tek yüksek kutu çizilir.
    const fullRows = pieces.length > 1 && pieces.every((p) => p.col === 0 && p.bits === l.perRow);
    const groups = fullRows ? [{ ...(pieces[0] as (typeof pieces)[number]), rows: pieces.length }] : pieces.map((p) => ({ ...p, rows: 1 }));
    // Satır sonuna taşan alanda ad ve değer en geniş parçaya yazılır, öteki parçalarda yalnızca ad görünür.
    const widest = groups.reduce((best, g, i) => (g.bits > (groups[best]?.bits ?? 0) ? i : best), 0);
    groups.forEach((p, i) => {
      const rect = { x: l.left + p.col * l.bitWidth, y: l.top + p.row * l.rowHeight, width: p.bits * l.bitWidth, height: p.rows * l.rowHeight };
      // Tek satırlık kutuda ad üstte, değer altta; yüksek kutuda ikisi ortada alt alta.
      const mid = rect.y + rect.height / 2;
      boxes.push({
        id: c.id,
        rect,
        showName: true,
        showValue: i === widest,
        nameY: p.rows > 1 ? mid - 4 : rect.y + 6 + l.nameFont * 0.9,
        valueY: p.rows > 1 ? mid + l.valueFont + 2 : rect.y + rect.height - 10,
      });
    });
  }
  return boxes;
}

export const headerHeight = (cells: readonly HeaderCell[], l: HeaderLayout): number => {
  const bits = cells.reduce((s, c) => Math.max(s, c.start + c.bits), 0);
  return l.top + Math.ceil(bits / l.perRow) * l.rowHeight;
};

// Yazıların genişliği: Figtree'de harf ortalama yazı boyunun 0,58 katı, IBM Plex Mono'da 0,6 katı.
export const nameWidth = (text: string, l: HeaderLayout): number => text.length * l.nameFont * 0.58;
export const valueWidth = (text: string, l: HeaderLayout): number => text.length * l.valueFont * 0.6;

// Kutuya sığmayan yazılar: ad ya da değer kutunun iç kenarlarını aşıyorsa kutunun kimliği listelenir.
// Ad kutunun üstünde, değer altındadır; ikisi de sığarsa birbirine değmez.
export function overflowingCells(cells: readonly HeaderCell[], l: HeaderLayout): string[] {
  const byId = new Map(cells.map((c) => [c.id, c]));
  const pad = 4;
  const out: string[] = [];
  for (const b of cellBoxes(cells, l)) {
    const c = byId.get(b.id) as HeaderCell;
    const room = b.rect.width - 2 * pad;
    const tooWide = (b.showName && nameWidth(c.name, l) > room) || (b.showValue && valueWidth(c.value, l) > room);
    if (tooWide && !out.includes(b.id)) out.push(b.id);
  }
  return out;
}
