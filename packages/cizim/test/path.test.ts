import { describe, expect, it } from 'vitest';
import { pointAt, polyline, smoothPath, type Vec3 } from '../src/index.ts';

const route: Vec3[] = [
  [0, 0, 0],
  [4, 0, 0],
  [4, 3, 0],
];

describe('smoothPath', () => {
  it('uç noktaları korur, köşeyi yumuşatır', () => {
    const s = smoothPath(route, 2);
    expect(s[0]).toEqual([0, 0, 0]);
    expect(s[s.length - 1]).toEqual([4, 3, 0]);
    expect(s.some((pt) => pt[0] === 4 && pt[1] === 0)).toBe(false);
  });

  it('iki noktalı yolu olduğu gibi bırakır', () => {
    expect(smoothPath([[0, 0, 0], [1, 1, 1]])).toEqual([[0, 0, 0], [1, 1, 1]]);
  });
});

describe('polyline ve pointAt', () => {
  const line = polyline(route);

  it('toplam uzunluğu hesaplar', () => {
    expect(line.total).toBe(7);
  });

  it('oranı uzunluğa göre yerleştirir', () => {
    expect(pointAt(line, 0)).toEqual([0, 0, 0]);
    expect(pointAt(line, 1)).toEqual([4, 3, 0]);
    expect(pointAt(line, 4 / 7)).toEqual([4, 0, 0]);
    expect(pointAt(line, 5.5 / 7)[1]).toBeCloseTo(1.5);
  });

  it('aralık dışı ve sayı olmayan oranı sınırlar', () => {
    expect(pointAt(line, -1)).toEqual([0, 0, 0]);
    expect(pointAt(line, 9)).toEqual([4, 3, 0]);
    expect(pointAt(line, Number.NaN)).toEqual([0, 0, 0]);
  });

  it('tek noktalı çizgide hep o noktayı verir, boş çizgiyi reddeder', () => {
    expect(pointAt(polyline([[2, 2, 2]]), 0.5)).toEqual([2, 2, 2]);
    expect(() => polyline([])).toThrow(RangeError);
  });
});
