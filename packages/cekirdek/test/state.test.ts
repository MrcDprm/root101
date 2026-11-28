import { describe, expect, it } from 'vitest';
import { applyPatch, resolveStates, TimelineError, type SceneState } from '../src/index.ts';

const initial: SceneState = { led: { on: false }, paket: { t: 0, renk: 'amber' } };

describe('applyPatch', () => {
  it('varlığın sadece verilen özelliklerini değiştirir', () => {
    const next = applyPatch(initial, { paket: { t: 1 } });
    expect(next.paket).toEqual({ t: 1, renk: 'amber' });
    expect(next.led).toBe(initial.led);
  });

  it('yeni varlık ekler, null verilen varlığı çıkarır', () => {
    const next = applyPatch(initial, { cevap: { t: 0 }, paket: null });
    expect(next.cevap).toEqual({ t: 0 });
    expect('paket' in next).toBe(false);
  });

  it('girdi durumunu değiştirmez', () => {
    const copy = JSON.parse(JSON.stringify(initial)) as SceneState;
    applyPatch(initial, { paket: { t: 1 }, led: null });
    expect(initial).toEqual(copy);
  });

  it('yama yoksa aynı durumu döner', () => {
    expect(applyPatch(initial, undefined)).toBe(initial);
  });
});

describe('resolveStates', () => {
  it('her adımın sonucunu önceki adımların üstüne kurar', () => {
    const states = resolveStates({
      initial,
      steps: [{ id: 'hazirlik' }, { id: 'yayin', patch: { paket: { t: 1 } } }, { id: 'led', patch: { led: { on: true } } }],
    });
    expect(states).toHaveLength(3);
    expect(states[0]).toEqual(initial);
    expect(states[1]?.paket?.t).toBe(1);
    expect(states[2]).toEqual({ led: { on: true }, paket: { t: 1, renk: 'amber' } });
  });

  it('adımsız zaman çizelgesini reddeder', () => {
    expect(() => resolveStates({ initial, steps: [] })).toThrow(TimelineError);
  });

  it('tekrar eden adım kimliğini reddeder', () => {
    expect(() => resolveStates({ initial, steps: [{ id: 'a' }, { id: 'a' }] })).toThrow(/a/);
  });

  it('negatif ya da sayı olmayan süreyi reddeder', () => {
    expect(() => resolveStates({ initial, steps: [{ id: 'a', duration: -1 }] })).toThrow(TimelineError);
    expect(() => resolveStates({ initial, steps: [{ id: 'a', duration: Number.NaN }] })).toThrow(TimelineError);
  });
});
