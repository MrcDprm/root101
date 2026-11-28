import { describe, expect, it } from 'vitest';
import { findOverlaps, focusRect, LABEL_ABOVE, placeLabels, sceneShapes, type SceneSpec } from '../src/index.ts';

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

describe('focusRect', () => {
  const opts = { aspect: 4 / 3, padding: 10 };

  it('hiçbir şey seçilmezse sahnenin tamamını verir', () => {
    expect(focusRect(base, [], opts)).toEqual({ x: 0, y: 0, width: 400, height: 300 });
  });

  it('seçilen cihazı kapsar, istenen orana uyar ve sahnenin içinde kalır', () => {
    const r = focusRect(base, ['switch'], opts);
    expect(r.width / r.height).toBeCloseTo(4 / 3);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(400.001);
    expect(r.y + r.height).toBeLessThanOrEqual(300.001);
    const sw = sceneShapes(base).find((s) => s.id === 'switch');
    for (const [x, y] of sw?.parts.flat() ?? []) {
      expect(x).toBeGreaterThanOrEqual(r.x);
      expect(x).toBeLessThanOrEqual(r.x + r.width);
      expect(y).toBeGreaterThanOrEqual(r.y);
      expect(y).toBeLessThanOrEqual(r.y + r.height);
    }
  });

  it('en küçük genişliğin altına inmez, sahneden büyük olamaz', () => {
    expect(focusRect(base, ['switch'], { ...opts, minWidth: 300 }).width).toBeGreaterThanOrEqual(300);
    const huge = focusRect(base, ['switch'], { ...opts, minWidth: 900 });
    expect(huge.x).toBeLessThanOrEqual(0);
    expect(huge.x + huge.width).toBeGreaterThanOrEqual(400);
  });

  it('cihaza bağlı etiketi de görüntüye alır', () => {
    const spec: SceneSpec = { ...base, tags: [{ id: 'e', anchor: [1, 1, 0], dx: 0, dy: -30, name: 'Switch', for: 'switch' }] };
    const r = focusRect(spec, ['switch'], opts);
    const tagTop = sceneShapes(spec).find((s) => s.id === 'e')?.parts[0]?.[0]?.[1] ?? 0;
    expect(r.y).toBeLessThanOrEqual(tagTop);
  });
});
