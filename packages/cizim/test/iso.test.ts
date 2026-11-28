import { describe, expect, it } from 'vitest';
import { boxCorners, boxFaces, faceRect, project, screenBounds, toPoints, type Projection } from '../src/index.ts';

const p: Projection = { scale: 10, originX: 100, originY: 50 };
const COS30 = Math.cos(Math.PI / 6);

describe('project', () => {
  it('başlangıç noktası ekrandaki başlangıca düşer', () => {
    expect(project([0, 0, 0], p)).toEqual([100, 50]);
  });

  it('x sağa ve aşağı, y sola ve aşağı, z yukarı gider', () => {
    const [x1, y1] = project([1, 0, 0], p);
    expect(x1).toBeCloseTo(100 + COS30 * 10);
    expect(y1).toBeCloseTo(55);
    const [x2, y2] = project([0, 1, 0], p);
    expect(x2).toBeCloseTo(100 - COS30 * 10);
    expect(y2).toBeCloseTo(55);
    expect(project([0, 0, 2], p)).toEqual([100, 30]);
  });
});

describe('boxFaces', () => {
  const b = { x: 1, y: 2, z: 0, w: 3, d: 2, h: 1 };

  it('üst yüz kutunun tepesinde, ön ve yan yüz kendi düzlemlerinde durur', () => {
    const f = boxFaces(b);
    expect(f.top.every(([, , z]) => z === 1)).toBe(true);
    expect(f.front.every(([, y]) => y === 4)).toBe(true);
    expect(f.side.every(([x]) => x === 4)).toBe(true);
  });

  it('köşe listesi sekiz farklı köşe verir', () => {
    expect(new Set(boxCorners(b).map((c) => c.join())).size).toBe(8);
  });
});

describe('faceRect', () => {
  const b = { x: 0, y: 0, z: 0, w: 6, d: 2, h: 1 };

  it('ön yüzde u boyunca x, v boyunca z değişir', () => {
    expect(faceRect(b, 'front', 1, 2, 0.1, 0.5)).toEqual([
      [1, 2, 0.1],
      [2, 2, 0.1],
      [2, 2, 0.5],
      [1, 2, 0.5],
    ]);
  });

  it('yan yüzde u boyunca y değişir, x sabit kalır', () => {
    expect(faceRect(b, 'side', 0.5, 1, 0, 1).every(([x]) => x === 6)).toBe(true);
  });
});

describe('toPoints ve screenBounds', () => {
  it('points metnini iki ondalıkla üretir', () => {
    expect(toPoints([[0, 0, 0], [0, 0, 1]], p)).toBe('100,50 100,40');
  });

  it('sınır kutusu bütün noktaları kapsar, boş listede sıfır döner', () => {
    expect(screenBounds([[0, 0, 0], [0, 0, 1]], p)).toEqual({ x: 100, y: 40, width: 0, height: 10 });
    expect(screenBounds([], p)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});
