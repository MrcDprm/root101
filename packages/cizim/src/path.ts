import type { Vec3 } from './iso.ts';

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// Kırık çizgiyi Chaikin yöntemiyle yumuşatır; uç noktalar yerinde kalır.
// Kablolar masada köşeli değil, kıvrılarak uzanır.
export function smoothPath(points: readonly Vec3[], iterations = 3): Vec3[] {
  let pts: Vec3[] = [...points];
  if (pts.length < 3) return pts;
  for (let k = 0; k < iterations; k++) {
    const out: Vec3[] = [pts[0] as Vec3];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i] as Vec3;
      const b = pts[i + 1] as Vec3;
      out.push(lerp3(a, b, 0.25), lerp3(a, b, 0.75));
    }
    out.push(pts[pts.length - 1] as Vec3);
    pts = out;
  }
  return pts;
}

export interface Polyline {
  readonly points: readonly Vec3[];
  readonly lengths: readonly number[];
  readonly total: number;
}

export function polyline(points: readonly Vec3[]): Polyline {
  if (points.length === 0) throw new RangeError('Çizgide en az bir nokta olmalı.');
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Vec3;
    const b = points[i] as Vec3;
    lengths.push((lengths[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return { points, lengths, total: lengths[lengths.length - 1] as number };
}

// Çizgi üzerinde, uzunluğun t oranındaki nokta. Paketler kablo üzerinde bununla yürür.
export function pointAt(line: Polyline, t: number): Vec3 {
  const { points, lengths, total } = line;
  if (points.length === 1 || total === 0) return points[0] as Vec3;
  const target = (Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0) * total;
  let i = 1;
  while (i < points.length - 1 && (lengths[i] as number) < target) i++;
  const l0 = lengths[i - 1] as number;
  const l1 = lengths[i] as number;
  const f = l1 > l0 ? (target - l0) / (l1 - l0) : 0;
  return lerp3(points[i - 1] as Vec3, points[i] as Vec3, f);
}
