import { resolveStates, type SceneState, type Timeline } from '@root101/cekirdek';
import { focusRect, type Rect, type SceneSpec } from '@root101/cizim';
import { frameToScene } from './ag.ts';

// Dar ekranda kamera her adımda o adımla ilgili cihazlara yaklaşır.
// Hangi cihazların ilgili olduğu adımın verisinden çıkarılır, elle yazılmaz.
export const NARROW_WIDTH = 560;
export const FOCUS_ASPECT = 4 / 3;
const MIN_WIDTH = 300;

const visiblePacket = (e: SceneState[string]) => e?.kind === 'packet' && (typeof e.opacity !== 'number' || e.opacity > 0.01);

// Bir adımın odaklanacağı cihaz ve kablolar: o adımda kabloda görünen paketlerin kabloları ve uçları,
// adımın değiştirdiği LED'lerin ve ekranların cihazları.
export function focusIds(scene: SceneSpec, prev: SceneState | undefined, cur: SceneState, changed: readonly string[]): string[] {
  const ids = new Set<string>();
  for (const state of [prev, cur]) {
    if (!state) continue;
    for (const e of Object.values(state)) {
      if (!visiblePacket(e)) continue;
      const cable = scene.cables.find((c) => c.id === e.cable);
      if (cable) [cable.id, cable.from, cable.to].forEach((id) => ids.add(id));
    }
  }
  for (const key of changed) {
    const e = cur[key] ?? prev?.[key];
    if ((e?.kind === 'led' || e?.kind === 'screen') && typeof e.device === 'string') ids.add(e.device);
  }
  return [...ids];
}

export function stepFocusRects(scene: SceneSpec, timeline: Timeline, aspect = FOCUS_ASPECT): Rect[] {
  const states = resolveStates(timeline);
  return states.map((state, i) => {
    const ids = focusIds(scene, states[i - 1], state, Object.keys(timeline.steps[i]?.patch ?? {}));
    const spec = frameToScene(scene, state);
    // Bölge genişledikçe etiketler büyür, büyüyen etiketler bölgeyi biraz daha genişletir; birkaç turda oturur.
    let rect = focusRect(spec, ids, { aspect, minWidth: MIN_WIDTH, padding: 14 });
    for (let k = 0; k < 4; k++) {
      rect = focusRect(spec, ids, { aspect, minWidth: MIN_WIDTH, padding: 14, tagScale: tagScaleFor(rect.width) });
    }
    return rect;
  });
}

export const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  width: a.width + (b.width - a.width) * t,
  height: a.height + (b.height - a.height) * t,
});

// Dar ekranda sahne küçüldükçe etiketler aynı oranda büyür ki yazıları okunur boyutta kalsın.
// 410 ile 680 birimlik sahnenin tamamı telefonda görünürken etiketler 1.66 kat büyür, yazı ekranda yaklaşık 10 piksel olur.
const TAG_REFERENCE_WIDTH = 410;
export const tagScaleFor = (viewWidth: number): number => Math.min(2, Math.max(1, viewWidth / TAG_REFERENCE_WIDTH));
