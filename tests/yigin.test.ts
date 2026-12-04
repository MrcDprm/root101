import { findOverlaps } from '@root101/cizim';
import { describe, expect, it } from 'vitest';
import { blockFill, FIVE_LAYERS, layerBox, rowHeight, SIDES, stackHeight, stackShapes, stackView, stackViewBox, type StackSpec } from '../src/lib/yigin.ts';

// Konudan bağımsız bir yığın. Gerçek yığınlardaki gibi en alttaki katman başlık eklemez, başlıkları fizikselin üstündeki
// en çok üç katman ekler; OSI'de oturum ve sunum ayrı başlık eklemez. Birim telefonda yarım sahneye ancak bu kadar sığar.
function specOf(layers: readonly string[]): StackSpec {
  const headers = layers.slice(1, -1).slice(-3).map((l) => ({ id: `${l}-baslik`, name: l.slice(0, 4).toUpperCase(), bytes: 20, layer: l }));
  return {
    layers,
    blocks: [...headers.reverse(), { id: 'veri', name: 'VERI', bytes: 120, layer: layers[0] ?? '' }],
    dataBlock: 'veri',
    bits: '00000000 00011011 00100001 …',
  };
}

// Birim gönderende aşağı iner, alıcıda yukarı çıkar; her katmanda o ana kadar eklenen bloklar görünür.
function walk(spec: StackSpec) {
  const n = spec.layers.length;
  const frames = [];
  for (let side = 0; side <= 1; side++) {
    for (let k = 0; k < n; k++) {
      const layer = side === 0 ? k : n - 1 - k;
      const added = new Set(spec.layers.slice(0, layer + 1));
      const blocks = Object.fromEntries(
        spec.blocks.filter((b) => added.has(b.layer)).map((b) => [`blok-${b.id}`, { kind: 'block', block: b.id, state: 'normal' }]),
      );
      frames.push({
        birim: { kind: 'pdu', side, layer, name: 'birim', bits: layer === n - 1 ? 1 : 0 },
        katman: { kind: 'active', side: side === 0 ? 'gonderen' : 'alici', layer: spec.layers[layer] },
        ...blocks,
      });
    }
  }
  return frames;
}

describe('katman yığını', () => {
  it('beş katmanda ölçüler önceki sabit düzenle aynı', () => {
    const spec = specOf(FIVE_LAYERS);
    expect(rowHeight(spec)).toBe(76);
    expect(stackHeight(spec)).toBe(446);
    expect(layerBox(spec, 'alici', 4)).toEqual({ x: 636, y: 362, width: 110, height: 64 });
  });

  it('yedi katmanda satırlar kısalır, sahne beş katmanlıdan çok uzamaz', () => {
    const spec = specOf(['uygulama', 'sunum', 'oturum', 'tasima', 'ag', 'bag', 'fiziksel']);
    expect(rowHeight(spec)).toBe(60);
    expect(stackHeight(spec)).toBeLessThanOrEqual(stackHeight(specOf(FIVE_LAYERS)) + 40);
  });

  it('dört katmanda satırlar beş katmanlıdaki boyda kalır', () => {
    expect(rowHeight(specOf(['uygulama', 'tasima', 'internet', 'ag-erisimi']))).toBe(76);
  });

  it.each([
    ['dört', ['uygulama', 'tasima', 'internet', 'ag-erisimi']],
    ['beş', [...FIVE_LAYERS]],
    ['yedi', ['uygulama', 'sunum', 'oturum', 'tasima', 'ag', 'bag', 'fiziksel']],
  ] as const)('%s katmanda her konumda üst üste binme yok, birim telefonda görünen yarıda', (_n, layers) => {
    const spec = specOf(layers);
    const problems = walk(spec).flatMap((frame, i) => {
      const view = stackView(spec, frame);
      const shapes = stackShapes(spec, view, 'Segment');
      const box = stackViewBox(spec, view);
      const unit = shapes.filter((x) => x.id.startsWith('blok-') || x.id === 'bitler' || x.id === 'birim-adi');
      const outside = unit.filter((x) => x.parts.some((part) => part.some(([px, py]) => px < box.x || px > box.x + box.width || py < 0 || py > stackHeight(spec))));
      return [...findOverlaps(shapes).map((o) => `${i}: ${o.join(' ile ')}`), ...outside.map((x) => `${i}: ${x.id} dışarıda`)];
    });
    expect(problems).toEqual([]);
  });

  it('başlık renkleri katmanların aşağıdan sırasına göre, kapsüllemedekiyle aynı; veri beyaz', () => {
    const five = specOf(FIVE_LAYERS);
    const fill = (spec: StackSpec, layer: string) => blockFill(spec, spec.blocks.find((b) => b.layer === layer && b.id !== 'veri') ?? spec.blocks[0]!);
    expect(['bag', 'ag', 'tasima'].map((l) => fill(five, l))).toEqual(['#ece2f6', '#d7f0de', '#d6e6f8']);
    expect(blockFill(five, five.blocks.find((b) => b.id === 'veri')!)).toBe('#ffffff');
    const tcpip = specOf(['uygulama', 'tasima', 'internet', 'ag-erisimi', 'kablo']);
    expect(fill(tcpip, 'ag-erisimi')).toBe('#ece2f6');
    // Dört başlık ekleyen katmanın hepsi farklı renkte ve hiçbiri veri gibi beyaz değil.
    const osi = { ...specOf(['uygulama', 'sunum', 'oturum', 'tasima', 'ag', 'bag', 'fiziksel']) };
    const withTls = { ...osi, blocks: [...osi.blocks, { id: 'tls', name: 'TLS', bytes: 5, layer: 'sunum' }] };
    const fills = ['bag', 'ag', 'tasima', 'sunum'].map((l) => fill(withTls, l));
    expect(new Set(fills).size).toBe(4);
    expect(fills).not.toContain('#ffffff');
  });

  it('konunun listesinde olmayan katman etkin sayılmaz', () => {
    const spec = specOf(FIVE_LAYERS);
    expect(stackView(spec, { k: { kind: 'active', side: 'gonderen', layer: 'sunum' } }).active).toBeNull();
    expect(stackView(spec, { k: { kind: 'active', side: SIDES[1], layer: 'ag' } }).active).toEqual({ side: 'alici', layer: 'ag' });
  });
});
