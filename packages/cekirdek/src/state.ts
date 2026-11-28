import type { SceneState, StatePatch, Timeline } from './types.ts';

export class TimelineError extends Error {
  override name = 'TimelineError';
}

// Yamayı duruma uygular. Girdiye dokunmaz, yeni bir durum döner.
export function applyPatch(state: SceneState, patch: StatePatch | undefined): SceneState {
  if (!patch) return state;
  const next: Record<string, SceneState[string]> = { ...state };
  for (const [id, change] of Object.entries(patch)) {
    if (change === null) {
      delete next[id];
    } else {
      next[id] = { ...state[id], ...change };
    }
  }
  return next;
}

// Her adımın sonundaki sahneyi baştan hesaplar.
// states[i], i. adım bittiğindeki sahnedir. Geri gitmek ve adıma atlamak bu dizi sayesinde
// tek bir dizi erişimine iner; hiçbir adım hareketi tersine oynatmak zorunda kalmaz.
export function resolveStates(timeline: Timeline): SceneState[] {
  if (timeline.steps.length === 0) {
    throw new TimelineError('Zaman çizelgesinde en az bir adım olmalı.');
  }
  const seen = new Set<string>();
  const states: SceneState[] = [];
  let current = timeline.initial;
  for (const step of timeline.steps) {
    if (seen.has(step.id)) {
      throw new TimelineError(`Adım kimliği tekrar ediyor: ${step.id}`);
    }
    if (step.duration !== undefined && !(step.duration >= 0)) {
      throw new TimelineError(`Adım süresi negatif olamaz: ${step.id}`);
    }
    seen.add(step.id);
    current = applyPatch(current, step.patch);
    states.push(current);
  }
  return states;
}
