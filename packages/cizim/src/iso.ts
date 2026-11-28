// Dünya koordinatı: x sağa ve aşağı, y sola ve aşağı, z yukarı uzanır. Birim, masadaki bir kare.
export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];

export interface Projection {
  // Bir dünya biriminin ekrandaki piksel karşılığı.
  readonly scale: number;
  // Dünya başlangıç noktasının ekrandaki yeri.
  readonly originX: number;
  readonly originY: number;
}

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const COS30 = Math.cos(Math.PI / 6);

export function project([x, y, z]: Vec3, p: Projection): Vec2 {
  return [p.originX + (x - y) * COS30 * p.scale, p.originY + (x + y) * 0.5 * p.scale - z * p.scale];
}

const round = (n: number) => Math.round(n * 100) / 100;

// Çizimde kullanılan izdüşüm: SVG çıktısı kısa kalsın diye iki ondalığa yuvarlanır.
export function projectRounded(pt: Vec3, p: Projection): Vec2 {
  const [x, y] = project(pt, p);
  return [round(x), round(y)];
}

// SVG polygon'un points özelliği için ekran koordinatları.
export function toPoints(pts: readonly Vec3[], p: Projection): string {
  return pts.map((pt) => project(pt, p).map(round).join(',')).join(' ');
}

// Kutunun görünen üç yüzü. Ön yüz y'nin büyük olduğu, ekranda sol alta bakan yüz;
// yan yüz x'in büyük olduğu, sağ alta bakan yüz.
export function boxFaces(b: Box): { top: Vec3[]; front: Vec3[]; side: Vec3[] } {
  const { x, y, z, w, d, h } = b;
  return {
    top: [
      [x, y, z + h],
      [x + w, y, z + h],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ],
    front: [
      [x, y + d, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ],
    side: [
      [x + w, y, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x + w, y, z + h],
    ],
  };
}

export type Face = 'top' | 'front' | 'side';

// Kutunun bir yüzünde, yüzün kendi biriminde verilen dikdörtgen.
// Ön yüzde u x boyunca, v z boyunca; yan yüzde u y boyunca, v z boyunca; üstte u x, v y boyunca.
export function faceRect(b: Box, face: Face, u0: number, u1: number, v0: number, v1: number): Vec3[] {
  const at = (u: number, v: number): Vec3 => {
    if (face === 'front') return [b.x + u, b.y + b.d, b.z + v];
    if (face === 'side') return [b.x + b.w, b.y + u, b.z + v];
    return [b.x + u, b.y + v, b.z + b.h];
  };
  return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
}

// Noktaların ekrandaki sınır kutusu. Çakışma hesabı bunu kullanır.
export function screenBounds(pts: readonly Vec3[], p: Projection): Rect {
  if (pts.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of pts) {
    const [sx, sy] = project(pt, p);
    minX = Math.min(minX, sx);
    minY = Math.min(minY, sy);
    maxX = Math.max(maxX, sx);
    maxY = Math.max(maxY, sy);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function boxCorners(b: Box): Vec3[] {
  const out: Vec3[] = [];
  for (const dx of [0, b.w]) for (const dy of [0, b.d]) for (const dz of [0, b.h]) out.push([b.x + dx, b.y + dy, b.z + dz]);
  return out;
}
