import { convexHull, type Vec2 } from '@root101/cekirdek';
import { project, type Projection, type Vec3 } from './iso.ts';

// Çakışma hesabının kendisi çekirdektedir; çizim yalnızca üç boyutlu şekli ekrana düşürüp zarfını alır.
export { convexHull, findOverlaps, polygonsIntersect, rectPolygon, shapesIntersect, strokeParts, type Shape } from '@root101/cekirdek';

export const outline = (pts: readonly Vec3[], p: Projection): Vec2[] => convexHull(pts.map((pt) => project(pt, p)));
