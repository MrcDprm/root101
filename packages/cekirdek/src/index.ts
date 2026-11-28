import type { PlayerState } from './player.ts';
import { easeInOutCubic, interpolateState } from './tween.ts';
import type { SceneState } from './types.ts';

export type { EntityState, SceneState, StatePatch, Step, Timeline, Value } from './types.ts';
export { applyPatch, resolveStates, TimelineError } from './state.ts';
export { clamp01, easeInOutCubic, interpolateState } from './tween.ts';
export {
  DEFAULT_DURATION,
  initialPlayer,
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
