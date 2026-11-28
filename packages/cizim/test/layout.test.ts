import { describe, expect, it } from 'vitest';
import { convexHull, findOverlaps, polygonsIntersect, rectPolygon, strokeParts, type Vec2 } from '../src/index.ts';

const square = (x: number, y: number, s = 10) => rectPolygon({ x, y, width: s, height: s });

describe('convexHull', () => {
  it('içteki noktaları atar', () => {
    const hull = convexHull([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [5, 5],
      [3, 7],
    ]);
    expect(hull).toHaveLength(4);
    expect(hull).not.toContainEqual([5, 5]);
  });

  it('üçten az noktayı olduğu gibi döner', () => {
    expect(convexHull([[1, 1]])).toEqual([[1, 1]]);
  });
});

describe('polygonsIntersect', () => {
  it('örtüşen kareleri yakalar', () => {
    expect(polygonsIntersect(square(0, 0), square(5, 5))).toBe(true);
  });

  it('ayrık ve yalnızca kenarı değen kareleri ayırır', () => {
    expect(polygonsIntersect(square(0, 0), square(20, 0))).toBe(false);
    expect(polygonsIntersect(square(0, 0), square(10, 0))).toBe(false);
  });

  it('köşegen boyunca yakın ama değmeyen şekilleri ayırır', () => {
    const tri: Vec2[] = [
      [0, 0],
      [10, 0],
      [0, 10],
    ];
    expect(polygonsIntersect(tri, square(6, 6, 4))).toBe(false);
  });

  it('doğru parçasını da şekil olarak kabul eder', () => {
    expect(polygonsIntersect([[-5, 5], [15, 5]], square(0, 0))).toBe(true);
    expect(polygonsIntersect([[-5, 20], [15, 20]], square(0, 0))).toBe(false);
  });

  it('boş şekil hiçbir şeyle kesişmez', () => {
    expect(polygonsIntersect([], square(0, 0))).toBe(false);
  });
});

describe('findOverlaps', () => {
  it('çakışan çiftleri listeler, izin verilenleri atlar', () => {
    const shapes = [
      { id: 'switch', parts: [square(0, 0, 20)] },
      { id: 'kablo', parts: [square(15, 15)], allow: ['switch'] },
      { id: 'etiket', parts: [square(10, 10)] },
    ];
    expect(findOverlaps(shapes)).toEqual([
      ['switch', 'etiket'],
      ['kablo', 'etiket'],
    ]);
  });
});

describe('strokeParts', () => {
  it('her çizgi parçası için çizgi kalınlığında bir dörtgen üretir', () => {
    const parts = strokeParts(
      [
        [0, 0],
        [10, 0],
        [10, 0],
        [10, 10],
      ],
      4,
    );
    expect(parts).toHaveLength(2);
    expect(parts[0]).toContainEqual([0, 2]);
    expect(parts[0]).toContainEqual([10, -2]);
  });
});
