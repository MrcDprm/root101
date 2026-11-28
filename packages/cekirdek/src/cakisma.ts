// Çakışma hesabı: sahnedeki şekillerin üst üste binip binmediği. Çizim dilinden bağımsızdır;
// sahne, şekillerini ekran koordinatlarında dış bükey parçalar olarak verir.

// Ekranda bir nokta: x sağa, y aşağı doğru artar.
export type Vec2 = readonly [number, number];

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// Ekrandaki noktaların dış bükey zarfı, saat yönünün tersine.
export function convexHull(points: readonly Vec2[]): Vec2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2] as Vec2, lower[lower.length - 1] as Vec2, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i] as Vec2;
    while (upper.length >= 2 && cross(upper[upper.length - 2] as Vec2, upper[upper.length - 1] as Vec2, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export function rectPolygon(r: Rect, pad = 0): Vec2[] {
  return [
    [r.x - pad, r.y - pad],
    [r.x + r.width + pad, r.y - pad],
    [r.x + r.width + pad, r.y + r.height + pad],
    [r.x - pad, r.y + r.height + pad],
  ];
}

function axesOf(poly: readonly Vec2[]): Vec2[] {
  const axes: Vec2[] = [];
  const n = poly.length;
  const edges = n === 2 ? 1 : n;
  for (let i = 0; i < edges; i++) {
    const a = poly[i] as Vec2;
    const b = poly[(i + 1) % n] as Vec2;
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const len = Math.hypot(ex, ey);
    if (len > 0) axes.push([-ey / len, ex / len]);
  }
  return axes;
}

function projectOn(poly: readonly Vec2[], axis: Vec2): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, y] of poly) {
    const d = x * axis[0] + y * axis[1];
    min = Math.min(min, d);
    max = Math.max(max, d);
  }
  return [min, max];
}

// Ayırıcı eksen testi: iki dış bükey şekil, örtüşme her eksende tolerance'tan büyükse kesişir.
// Bir doğru parçası da iki noktalı şekil olarak verilebilir.
export function polygonsIntersect(a: readonly Vec2[], b: readonly Vec2[], tolerance = 0.5): boolean {
  if (a.length === 0 || b.length === 0) return false;
  for (const axis of [...axesOf(a), ...axesOf(b)]) {
    const [aMin, aMax] = projectOn(a, axis);
    const [bMin, bMax] = projectOn(b, axis);
    const overlap = Math.min(aMax, bMax) - Math.max(aMin, bMin);
    if (overlap < 0) return false;
    // Doğru parçasının kendi normali üstündeki izdüşümü tek bir noktadır; o eksende tolerans uygulanmaz.
    const hasWidth = aMax - aMin > tolerance && bMax - bMin > tolerance;
    if (hasWidth && overlap <= tolerance) return false;
  }
  return true;
}

// Sahnedeki bir şekil. parts dış bükey parçalardır; kablo gibi uzun şekiller parçalara bölünür.
export interface Shape {
  readonly id: string;
  readonly parts: readonly (readonly Vec2[])[];
  // Bu şekille üst üste gelmesi doğal olanlar, örneğin kablonun takılı olduğu cihaz.
  readonly allow?: readonly string[];
}

export function shapesIntersect(a: Shape, b: Shape): boolean {
  return a.parts.some((pa) => b.parts.some((pb) => polygonsIntersect(pa, pb)));
}

// Üst üste binen bütün şekil çiftleri. Boş liste, sahnenin temiz olduğu anlamına gelir.
export function findOverlaps(shapes: readonly Shape[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i] as Shape;
      const b = shapes[j] as Shape;
      if (a.allow?.includes(b.id) || b.allow?.includes(a.id)) continue;
      if (shapesIntersect(a, b)) out.push([a.id, b.id]);
    }
  }
  return out;
}

// Kalın bir çizgiyi, her parçası çizgi kalınlığında birer dörtgen olacak şekilde böler.
export function strokeParts(points: readonly Vec2[], width: number): Vec2[][] {
  const half = width / 2;
  const parts: Vec2[][] = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1] as Vec2;
    const [bx, by] = points[i] as Vec2;
    const len = Math.hypot(bx - ax, by - ay);
    if (len === 0) continue;
    const nx = (-(by - ay) / len) * half;
    const ny = ((bx - ax) / len) * half;
    parts.push([
      [ax + nx, ay + ny],
      [bx + nx, by + ny],
      [bx - nx, by - ny],
      [ax - nx, ay - ny],
    ]);
  }
  return parts;
}

// Görüntü alanının dışına taşan şekiller. Boş liste, her şeyin göründüğü anlamına gelir.
export function outOfView(shapes: readonly Shape[], width: number, height: number): string[] {
  return shapes
    .filter((s) => s.parts.some((part) => part.some(([x, y]) => x < 0 || y < 0 || x > width || y > height)))
    .map((s) => s.id);
}
