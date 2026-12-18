import type { Said, TopicDef } from './kol.ts';

// Bellek yönetimi ünitesinin ortak sahne verisi. Her konu kendi benzetimini kurar ve her an için bu çerçeveyi üretir:
// solda üstte işlemcinin ürettiği adres ve alanları, sağda üstte çeviri birimi ve tablosu, ortada fiziksel bellek ve
// gerekirse disk, altta adım adım erişim kaydı. Yazılar ya düz metindir, ya da anahtarla gelir ve dili sahne seçer.
// Dosya sistemi ünitesi de aynı dört kutulu sahneyi kendi yazılarıyla kullanır: istek, tablo, disk ve işlem kaydı.

export type Txt = string | Said;
// Sahne yazılarının her ünitede bulunan kısmı; geri kalan anahtarlar konudan konuya değişir.
export interface SceneLabels {
  readonly lang: 'tr' | 'en';
  readonly start: string;
}
// Bir hücrenin ya da erişimin sonucu: başarılı, TLB'de bulundu, bulunamadı, sayfa hatası, tuzak, yeni yüklendi, çıkarıldı.
export type Mark = 'ok' | 'hit' | 'miss' | 'fault' | 'trap' | 'new' | 'gone' | null;

export interface MemCell {
  // Hücrenin göreli genişliği; bitişik bellekte KB, sayfalı bellekte hep 1.
  readonly w: number;
  readonly text: Txt;
  // Sahibinin sırası; renk buradan gelir. null boş alandır.
  readonly owner: number | null;
  readonly mark: Mark;
  // Çizilmeyen boşluk: alttaki satırı üsttekinin bir bölgesiyle hizalamak için.
  readonly hidden?: boolean;
}
export interface MemRow {
  readonly label: Txt;
  readonly cells: readonly MemCell[];
}
export interface AddrField {
  readonly name: Txt;
  readonly value: string;
  // 0 sayfa ya da kesim numarası, 1 kayma, 2 düz adres.
  readonly tone: 0 | 1 | 2;
}
// Disk kafasının yolu: yatayda adımlar, dikeyde silindir; üstte 0, altta en büyük silindir. İlk nokta başlangıçtır.
// jump, istek karşılamadan başa dönüşü gösterir ve kesik çizilir.
export interface HeadChart {
  readonly max: number;
  // Bütün adımların sayısı, başlangıç dahil; grafik adım adım uzarken ölçek değişmez.
  readonly slots: number;
  readonly points: readonly { readonly at: number; readonly jump: boolean; readonly mark: Mark }[];
}
export interface MemFrame {
  readonly owners: readonly string[];
  readonly addr: { readonly title: Txt; readonly op: Txt | null; readonly fields: readonly AddrField[]; readonly result: Txt | null; readonly mark: Mark };
  readonly mmu: {
    readonly title: Txt;
    readonly cols: readonly Txt[];
    readonly rows: readonly (readonly Txt[])[];
    // Bu adımda bakılan satır ve sonucu.
    readonly hit: number | null;
    readonly mark: Mark;
    readonly note: Txt | null;
  };
  // Satırlar yerine grafik de çizilebilir; o zaman satır verilmez.
  readonly memory: { readonly title: Txt; readonly rows: readonly MemRow[]; readonly chart?: HeadChart };
  // Kayıt kutularının yazısı çoğunlukla sayı ya da addır; dile göre değişecekse anahtarla gelir.
  readonly trace: { readonly slots: number; readonly items: readonly { readonly text: Txt; readonly mark: Mark }[]; readonly stats: readonly Txt[] };
  readonly time: number;
  readonly event: Txt | null;
  readonly summary: Txt | null;
  readonly done: boolean;
}
export type MemTopicDef<P> = TopicDef<P, MemFrame>;

export type Box = readonly [number, number, number, number];
export interface MemLayout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  // Kutular: x0, x1, y0, y1.
  readonly addr: Box;
  readonly mmu: Box;
  readonly memory: Box;
  readonly trace: Box;
  readonly lineH: number;
  readonly pad: number;
  readonly footY: number;
  // Bellek satırlarının solundaki ad sütunu.
  readonly label: number;
}
export const MEM_WIDE: MemLayout = {
  width: 600,
  height: 400,
  font: 13,
  addr: [14, 232, 14, 136],
  mmu: [242, 586, 14, 136],
  memory: [14, 586, 146, 262],
  trace: [14, 586, 272, 374],
  lineH: 16,
  pad: 10,
  footY: 392,
  label: 74,
};
// Dar yerleşim 375 piksel genişliğindeki telefonda sahne kutusuna kaydırmadan sığsın diye kısadır.
export const MEM_NARROW: MemLayout = {
  width: 400,
  height: 290,
  font: 11,
  addr: [4, 150, 8, 98],
  mmu: [156, 396, 8, 98],
  memory: [4, 396, 104, 192],
  trace: [4, 396, 198, 278],
  lineH: 12.5,
  pad: 6,
  footY: 288,
  label: 50,
};
export const textWidth = (text: string, font: number) => [...text].length * font * 0.6;
const narrowOf = (v: MemLayout) => v.width < 500;

// Adres kutusu: başlık, işlem satırı, alan kutuları ve sonuç satırı. Alanlar kutuyu değerlerinin uzunluğuyla orantılı
// paylaşır; 10 bitlik ofset 2 bitlik sayfa numarasından geniş olur.
export function addrGeometry(v: MemLayout, values: readonly string[]) {
  const fields = values.length;
  const A = v.addr;
  const fs = v.font;
  const x = A[0] + v.pad;
  const w = A[1] - A[0] - 2 * v.pad;
  const titleY = A[2] + v.pad + fs - 1;
  const opY = titleY + v.lineH + 2;
  const gap = 5;
  const fieldTop = opY + 6;
  const fieldH = narrowOf(v) ? 26 : 34;
  const weights = values.map((t) => Math.max(4, [...t].length));
  const total = weights.reduce((a, b) => a + b, 0);
  const room = w - gap * Math.max(0, fields - 1);
  const fieldW = (k: number) => (room * weights[k]!) / total;
  const fieldX = (k: number) => x + weights.slice(0, k).reduce((a, b) => a + (room * b) / total + gap, 0);
  const resultY = fieldTop + fieldH + fs + 2;
  return { x, w, titleY, opY, gap, fieldTop, fieldH, fieldW, fieldX, resultY };
}
// Çeviri birimi: başlık, tablo başlığı ve satırlar, en altta not.
export function mmuGeometry(v: MemLayout, cols: number) {
  const M = v.mmu;
  const fs = v.font;
  const x = M[0] + v.pad;
  const w = M[1] - M[0] - 2 * v.pad;
  const titleY = M[2] + v.pad + fs - 1;
  const colW = w / Math.max(1, cols);
  const rowY = (k: number) => titleY + 2 + (k + 1) * (v.lineH - 1.5);
  const noteY = M[3] - v.pad + 1;
  return { x, w, titleY, colW, rowY, noteY };
}
// Fiziksel bellek: başlık, sonra her satır solunda adıyla; hücre genişliği göreli genişlikle orantılı.
export function memoryGeometry(v: MemLayout, rows: number) {
  const B = v.memory;
  const fs = v.font;
  const x = B[0] + v.pad;
  const titleY = B[2] + v.pad + fs - 1;
  const cellsX = x + v.label;
  const cellsW = B[1] - v.pad - cellsX;
  const top = titleY + 7;
  const gap = rows > 2 ? 2 : 4;
  const rowH = Math.min(narrowOf(v) ? 24 : 32, (B[3] - v.pad - top - gap * Math.max(0, rows - 1)) / Math.max(1, rows));
  const rowTop = (r: number) => top + r * (rowH + gap);
  return { x, titleY, cellsX, cellsW, top, gap, rowH, rowTop };
}
// Kafa grafiği bellek kutusunda çizilir: solda ad sütununda silindir sınırları, noktaların üstünde silindir numarası.
export function chartGeometry(v: MemLayout, slots: number) {
  const g = memoryGeometry(v, 1);
  const fs = v.font;
  const top = g.top + fs - 2;
  // Altta bir satırlık yer kalır: çukurdaki noktanın etiketi noktanın altına yazılır.
  const bottom = v.memory[3] - v.pad - fs;
  const stepW = g.cellsW / Math.max(1, slots);
  const px = (i: number) => g.cellsX + (i + 0.5) * stepW;
  const py = (at: number, max: number) => top + (at / Math.max(1, max)) * (bottom - top);
  return { x: g.x, titleY: g.titleY, cellsX: g.cellsX, top, bottom, stepW, px, py };
}
// Erişim kaydı: üstte durum satırı, sonra her erişim bir kutu, altta sayaçlar.
export function traceGeometry(v: MemLayout, slots: number) {
  const T = v.trace;
  const fs = v.font;
  const x = T[0] + v.pad;
  const w = T[1] - T[0] - 2 * v.pad;
  const statusY = T[2] + v.pad + fs - 1;
  const gap = 3;
  const chipTop = statusY + 7;
  const chipW = (w - gap * Math.max(0, slots - 1)) / Math.max(1, slots);
  const chipH = narrowOf(v) ? 20 : 26;
  const statY = (k: number) => chipTop + chipH + fs + 1 + k * (fs + 3);
  return { x, w, statusY, gap, chipTop, chipW, chipH, statY };
}

export const r2 = (x: number) => Math.round(x * 100) / 100;
export const percent = (x: number) => Math.round(x * 100);

// Bellek hücresinin yazısı: verilen seçeneklerden dar sahnedeki hücreye sığan ilki, hiçbiri sığmazsa boş. Hücre geniş
// sahnede daha geniş olduğu için orada da sığar. w hücrenin göreli genişliği, total satırın toplamıdır.
export function fitText(options: readonly string[], w: number, total: number): string {
  const v = MEM_NARROW;
  const room = (w / total) * memoryGeometry(v, 2).cellsW - 4;
  return options.find((t) => textWidth(t, v.font - 3) <= room) ?? '';
}
