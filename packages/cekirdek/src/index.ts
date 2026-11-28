import type { PlayerState } from './player.ts';
import { easeInOutCubic, interpolateState } from './tween.ts';
import type { SceneState } from './types.ts';

// Root 101 ve Minima 101'in ortak çekirdeği: durum tabanlı adım motoru, oynatıcı mantığı,
// çakışma hesabı, soru mantığı ve eksik çeviri kontrolü. Görünüşe dair hiçbir şey içermez.
// React kancaları ayrı giriş noktasındadır: @root101/cekirdek/react.

export type { EntityState, SceneState, StatePatch, Step, Timeline, Value } from './types.ts';
export { applyPatch, resolveStates, TimelineError } from './state.ts';
export { clamp01, easeInOutCubic, interpolateState } from './tween.ts';
export {
  DEFAULT_DURATION,
  initialPlayer,
  keyAction,
  playerReducer,
  type PlayerAction,
  type PlayerConfig,
  type PlayerState,
} from './player.ts';

// Oynatıcının o anki karesi: önceki adımın sonucundan bu adımın sonucuna doğru ara sahne.
export function frameAt(states: readonly SceneState[], player: PlayerState): SceneState {
  const to = states[player.step];
  if (!to) throw new RangeError(`Adım yok: ${player.step}`);
  const from = states[player.step - 1] ?? to;
  return interpolateState(from, to, easeInOutCubic(player.progress));
}

export {
  convexHull,
  findOverlaps,
  outOfView,
  polygonsIntersect,
  rectPolygon,
  shapesIntersect,
  strokeParts,
  type Rect,
  type Shape,
  type Vec2,
} from './cakisma.ts';
export { initialQuiz, quizReducer, quizResult, workedView, type QuizAction, type QuizState, type WorkedView } from './sinav.ts';
export { translationDiff } from './ceviri.ts';
