import type { EntityState, SceneState, Value } from './types.ts';

export const clamp01 = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t);

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

// Sayı olmayan değerler, örneğin renk adı ya da etiket, geçişin ortasında bir kerede değişir.
const SWITCH_AT = 0.5;

function mixValue(a: Value, b: Value, t: number): Value {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  return t < SWITCH_AT ? a : b;
}

function withOpacity(entity: EntityState, factor: number): EntityState {
  const base = typeof entity.opacity === 'number' ? entity.opacity : 1;
  return { ...entity, opacity: base * factor };
}

// İki sahne arasında t anındaki ara sahne.
// Sahneye giren varlık görünmezden belirir, çıkan varlık solar ve t=1'de kaybolur.
export function interpolateState(from: SceneState, to: SceneState, t: number): SceneState {
  const k = clamp01(t);
  if (k === 0) return from;
  if (k === 1) return to;
  const out: Record<string, EntityState> = {};
  for (const [id, b] of Object.entries(to)) {
    const a = from[id];
    if (!a) {
      out[id] = withOpacity(b, k);
      continue;
    }
    const mixed: Record<string, Value> = {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const av = a[key];
      const bv = b[key];
      if (av === undefined) mixed[key] = bv as Value;
      else if (bv === undefined) mixed[key] = av;
      else mixed[key] = mixValue(av, bv, k);
    }
    out[id] = mixed;
  }
  for (const [id, a] of Object.entries(from)) {
    if (!(id in to)) out[id] = withOpacity(a, 1 - k);
  }
  return out;
}
