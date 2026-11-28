import { describe, expect, it } from 'vitest';
import { findOverlaps, LABEL_ABOVE, placeLabels, sceneShapes, type SceneSpec } from '../src/index.ts';

const base: SceneSpec = {
  width: 400,
  height: 300,
  projection: { scale: 24, originX: 200, originY: 40 },
  desk: { w: 8, d: 6 },
  devices: [{ id: 'switch', kind: 'switch', x: 1, y: 1 }],
  cables: [
    {
      id: 'k',
      from: 'switch',
      to: 'switch',
      color: 'blue',
      route: [
        [1.6, 5.5, 0],
        [1.6, 3.62, 0.3],
      ],
    },
  ],
  packets: [],
  tags: [],
};

describe('placeLabels', () => {
  it('üstü boşsa etiketi paketin üstüne koyar', () => {
    const spec = { ...base, packets: [{ id: 'p', cable: 'k', t: 0, color: '#f2b134', label: 'ARP ?' }] };
    expect(placeLabels(spec).get('p')).toEqual(LABEL_ABOVE);
  });

  it('üstü doluysa etiketi boş bir yana taşır ve çakışma kalmaz', () => {
    const spec = { ...base, packets: [{ id: 'p', cable: 'k', t: 0.9, color: '#f2b134', label: 'ARP ?' }] };
    expect(placeLabels(spec).get('p')).not.toEqual(LABEL_ABOVE);
    expect(findOverlaps(sceneShapes(spec))).toEqual([]);
  });

  it('saydam ya da yarı saydam paketin etiketi yerleştirilmez', () => {
    for (const opacity of [0, 0.5]) {
      const spec = { ...base, packets: [{ id: 'p', cable: 'k', t: 0, color: '#f2b134', label: 'ARP ?', opacity }] };
      expect(placeLabels(spec).has('p')).toBe(false);
    }
  });
});
