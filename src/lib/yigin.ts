import { rectPolygon, type Rect, type SceneState, type Shape, type Timeline } from '@root101/cekirdek';
import type { FrameSpec } from './cerceve.ts';

// Katman yığını: gönderen ve alıcının katmanları, aralarında aşağı inip yukarı çıkan veri birimi.
// Veri birimi başlık bloklarından oluşur; gönderende her katman bir blok ekler, alıcıda aynı blok soyulur.
// Katmanların listesi konudan gelir: kapsüllemede beş katman, OSI'de yedi, TCP/IP'de dört.

// Kurose ve Ross'un beş katmanlı modeli; kapsülleme bunu kullanır.
export const FIVE_LAYERS = ['uygulama', 'tasima', 'ag', 'bag', 'fiziksel'] as const;
export const SIDES = ['gonderen', 'alici'] as const;
export type Side = (typeof SIDES)[number];

export interface BlockSpec {
  readonly id: string;
  // Blokta yazan kısa ad, örneğin TCP; dile göre değişmez.
  readonly name: string;
  readonly bytes: number;
  // Bloğu ekleyen katman.
  readonly layer: string;
}

export interface StackSpec {
  // Katmanların kimlikleri, yukarıdan aşağı; adları ve görevleri dil dosyasının cihazlar bölümündedir.
  readonly layers: readonly string[];
  // Veri biriminin blokları, kabloda göründükleri sırayla: Ethernet başlığı en önde, FCS en sonda.
  readonly blocks: readonly BlockSpec[];
  // Taşınan verinin bloğu, örneğin HTTP isteği; başlık değil, en geniş çizilir.
  readonly dataBlock: string;
  // Fiziksel katmanda kabloya çıkan ilk bitler.
  readonly bits: string;
}

// Bir yığın konusunun seçilen protokollerden üretilen hali: kapsülleme ve OSI deneyleri bunu döndürür.
export interface StackRun {
  readonly stack: StackSpec;
  readonly timeline: Timeline;
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly details: Readonly<Record<string, { readonly ip: string; readonly mac: string }>>;
  // Adım metinlerindeki {değişken} yerlerine yazılan değerler.
  readonly vars: Readonly<Record<string, string>>;
}

// Adımların değiştirdiği varlıklar:
// pdu:    veri birimi; side 0 gönderen, 1 alıcı; layer katmanın sırası, 0 en üstteki; ikisi de geçişte kayar.
//         name, birimin dil dosyasındaki adı, örneğin segment; bits 1 ise birim bit dizisi olarak çizilir.
// block:  birimin bir bloğu; state new eklenen, read alıcının okuduğu, normal diğerleri.
// active: o adımda çalışan katman.
// terminal ve frame, masa sahnesindekiyle aynıdır.
export interface StackView {
  readonly pdu: { readonly side: number; readonly layer: number; readonly name: string; readonly bits: boolean } | null;
  readonly blocks: readonly { readonly id: string; readonly state: string; readonly opacity: number }[];
  readonly active: { readonly side: Side; readonly layer: string } | null;
}

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const num = (v: unknown) => (typeof v === 'number' ? v : undefined);

export function stackView(spec: StackSpec, frame: SceneState): StackView {
  const all = Object.values(frame);
  const p = all.find((e) => e.kind === 'pdu');
  const a = all.find((e) => e.kind === 'active');
  const blocks = spec.blocks
    .map((b) => {
      const e = all.find((x) => x.kind === 'block' && x.block === b.id);
      return e ? { id: b.id, state: str(e.state) ?? 'normal', opacity: num(e.opacity) ?? 1 } : null;
    })
    .filter((b) => b !== null);
  return {
    pdu: p ? { side: num(p.side) ?? 0, layer: num(p.layer) ?? 0, name: str(p.name) ?? '', bits: (num(p.bits) ?? 0) >= 0.5 } : null,
    blocks,
    active: a && SIDES.includes(a.side as Side) && spec.layers.includes(String(a.layer)) ? { side: a.side as Side, layer: String(a.layer) } : null,
  };
}

// Ölçüler. Sahnenin iki yarısı vardır; telefonda kamera veri biriminin bulunduğu yarıya bakar.
export const STACK = {
  width: 760,
  half: 380,
  top: 52,
  // Beş katmana kadar satır yüksekliği; daha çok katmanda satırlar sahne telefona sığsın diye kısalır.
  rowHeight: 76,
  rowHeightMin: 60,
  boxX: 14,
  boxWidth: 110,
  // Veri biriminin gönderen kutularına uzaklığı; alıcıda aynası. Birimin telefonda görünen yarıya sığdığını testler denetler.
  areaX: 134,
  blockHeight: 42,
  nameFont: 13,
  bytesFont: 11.5,
  labelFont: 11.5,
  layerFont: 13.5,
} as const;
// Beş katmanın toplam yüksekliği; yedi katman, 60 piksellik satırlarla bunu biraz aşar.
const FIVE_ROWS = 5 * STACK.rowHeight;
export const rowHeight = (spec: StackSpec): number =>
  spec.layers.length <= 5 ? STACK.rowHeight : Math.max(STACK.rowHeightMin, Math.floor(FIVE_ROWS / spec.layers.length));
export const stackHeight = (spec: StackSpec): number => STACK.top + spec.layers.length * rowHeight(spec) + 14;

export const rowY = (spec: StackSpec, layer: number): number => STACK.top + layer * rowHeight(spec);

export function layerBox(spec: StackSpec, side: Side, layer: number): Rect {
  const x = side === 'gonderen' ? STACK.boxX : STACK.width - STACK.boxX - STACK.boxWidth;
  return { x, y: rowY(spec, layer) + 6, width: STACK.boxWidth, height: rowHeight(spec) - 12 };
}

// Katman kutusundaki adın yaklaşık genişliği; yazı kalın olduğu için harf başına biraz daha geniş sayılır.
export const layerNameWidth = (text: string): number => text.length * STACK.layerFont * 0.6;

// Başlık bloklarının renkleri, aşağıdan yukarı başlık ekleyen katmanların sırasıyla: önce bağ, sonra ağ, sonra taşıma.
// Renk katmanın adına değil sırasına bağlıdır; TCP/IP'nin ağ erişimi katmanı da OSI'nin veri bağı da mor olur.
// Taşınan veri her zaman beyazdır.
const HEADER_FILLS = ['#ece2f6', '#d7f0de', '#d6e6f8', '#fbe5cc', '#f7dbe4'] as const;
export function blockFill(spec: StackSpec, block: BlockSpec): string {
  if (block.id === spec.dataBlock) return '#ffffff';
  const headerLayers = [...new Set(spec.blocks.filter((b) => b.id !== spec.dataBlock).map((b) => b.layer))].sort(
    (a, b) => spec.layers.indexOf(b) - spec.layers.indexOf(a),
  );
  return HEADER_FILLS[headerLayers.indexOf(block.layer)] ?? '#ffffff';
}

// Blok genişliği: adı ve bayt sayısı sığacak kadar. Veri bloğu en az 70 piksel, taşınan şey o.
const bytesText = (b: BlockSpec) => `${b.bytes} B`;
export const blockWidth = (b: BlockSpec, isData: boolean): number =>
  Math.max(isData ? 70 : 0, Math.max(b.name.length * STACK.nameFont * 0.58, bytesText(b).length * STACK.bytesFont * 0.6) + 14);
export const blockLabel = bytesText;

export interface PlacedBlock {
  readonly id: string;
  readonly rect: Rect;
}

// Birim, bulunduğu tarafın katmanlarına yaslanır: gönderende kutuların sağında, alıcıda solunda.
// Kablodan geçerken iki konum arasında kayar.
function unitX(side: number, width: number): number {
  const sender = STACK.areaX;
  const receiver = STACK.width - STACK.areaX - width;
  return sender + (receiver - sender) * side;
}

// Görünen blokların yeri: birim, bulunduğu katmanın satırında durur.
export function placeBlocks(spec: StackSpec, view: StackView): PlacedBlock[] {
  if (!view.pdu) return [];
  const shown = view.blocks.filter((b) => b.opacity > 0).map((b) => spec.blocks.find((s) => s.id === b.id) as BlockSpec);
  const widths = shown.map((b) => blockWidth(b, b.id === spec.dataBlock));
  const total = widths.reduce((s, w) => s + w, 0);
  let x = unitX(view.pdu.side, total);
  const y = rowY(spec, view.pdu.layer) + rowHeight(spec) / 2 - STACK.blockHeight / 2 + 6;
  return shown.map((b, i) => {
    const rect = { x, y, width: widths[i] as number, height: STACK.blockHeight };
    x += widths[i] as number;
    return { id: b.id, rect };
  });
}

// Bit dizisinin kutusu: fiziksel katmanda bloklar yerine çizilir.
export function bitsRect(spec: StackSpec, view: StackView): Rect | null {
  if (!view.pdu) return null;
  const w = spec.bits.length * 12 * 0.6 + 16;
  return { x: unitX(view.pdu.side, w), y: rowY(spec, view.pdu.layer) + rowHeight(spec) / 2 - 11 + 6, width: w, height: 22 };
}

// Birimin adı, blokların hemen üstünde.
export function pduNameRect(blocks: readonly PlacedBlock[], bits: Rect | null, text: string): Rect | null {
  const first = blocks[0]?.rect ?? bits;
  if (!first) return null;
  return { x: first.x, y: first.y - STACK.labelFont - 5, width: text.length * STACK.labelFont * 0.58, height: STACK.labelFont };
}

// Telefonda görünen yarı: veri biriminin bulunduğu taraf; kablodayken kamera onunla birlikte kayar.
export const stackViewBox = (spec: StackSpec, view: StackView): Rect => ({ x: (view.pdu?.side ?? 0) * STACK.half, y: 0, width: STACK.half, height: stackHeight(spec) });

// Çakışma testi için şekiller: katman kutuları, bloklar ya da bitler, birimin adı.
export function stackShapes(spec: StackSpec, view: StackView, pduName: string): Shape[] {
  const shapes: Shape[] = [];
  for (const side of SIDES) spec.layers.forEach((l, i) => shapes.push({ id: `${side}-${l}`, parts: [rectPolygon(layerBox(spec, side, i))] }));
  const blocks = view.pdu?.bits ? [] : placeBlocks(spec, view);
  // Bloklar yan yana durur; kenarları birbirine değer, bu doğaldır.
  for (const b of blocks) shapes.push({ id: `blok-${b.id}`, parts: [rectPolygon(b.rect, -0.5)] });
  const bits = view.pdu?.bits ? bitsRect(spec, view) : null;
  if (bits) shapes.push({ id: 'bitler', parts: [rectPolygon(bits)] });
  const name = pduNameRect(blocks, bits, pduName);
  if (name) shapes.push({ id: 'birim-adi', parts: [rectPolygon(name)] });
  return shapes;
}
