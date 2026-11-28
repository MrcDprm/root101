import { findOverlaps, outOfBounds, sceneShapes, type SceneSpec } from '@root101/cizim';
import { describe, expect, it } from 'vitest';
import { onizlemeSahnesi } from '../src/components/onizleme/sahne.ts';

describe('önizleme sahnesi', () => {
  const shapes = sceneShapes(onizlemeSahnesi);

  it('hiçbir şey üst üste binmiyor', () => {
    expect(findOverlaps(shapes)).toEqual([]);
  });

  it('hiçbir şey sahnenin dışına taşmıyor', () => {
    expect(outOfBounds(onizlemeSahnesi, shapes)).toEqual([]);
  });

  // Testin gerçekten hata yakaladığını görmek için sahne bilerek bozulur.
  it('etiket bir cihazın üstüne taşınırsa yakalanır', () => {
    const broken: SceneSpec = {
      ...onizlemeSahnesi,
      tags: onizlemeSahnesi.tags.map((t) => (t.id === 'etiket-a' ? { ...t, anchor: [8, 6, 0.8], dx: 0, dy: 0 } : t)),
    };
    expect(findOverlaps(sceneShapes(broken))).toContainEqual(['switch', 'etiket-a']);
  });

  it('cihaz bir kablonun üstüne kayarsa yakalanır', () => {
    const broken: SceneSpec = {
      ...onizlemeSahnesi,
      devices: onizlemeSahnesi.devices.map((d) => (d.id === 'b' ? { ...d, x: 12.8, y: 9.4 } : d)),
    };
    expect(findOverlaps(sceneShapes(broken))).toContainEqual(['b', 'kablo-sunucu']);
  });

  it('sahne dışına itilen etiket yakalanır', () => {
    const broken: SceneSpec = {
      ...onizlemeSahnesi,
      tags: onizlemeSahnesi.tags.map((t) => (t.id === 'etiket-b' ? { ...t, dy: 60 } : t)),
    };
    expect(outOfBounds(broken, sceneShapes(broken))).toContain('etiket-b');
  });
});
