import { describe, expect, it } from 'vitest';
import { easeInOutCubic, frameAt, initialPlayer, interpolateState, type SceneState } from '../src/index.ts';

const from: SceneState = { paket: { t: 0, renk: 'amber' }, eski: { x: 1 } };
const to: SceneState = { paket: { t: 1, renk: 'yesil' }, yeni: { x: 2, opacity: 0.5 } };

describe('interpolateState', () => {
  it('sayıları doğrusal karıştırır', () => {
    expect(interpolateState(from, to, 0.25).paket?.t).toBeCloseTo(0.25);
  });

  it('sayı olmayan değeri geçişin ortasında değiştirir', () => {
    expect(interpolateState(from, to, 0.49).paket?.renk).toBe('amber');
    expect(interpolateState(from, to, 0.5).paket?.renk).toBe('yesil');
  });

  it('giren varlık belirir, çıkan varlık solar', () => {
    const mid = interpolateState(from, to, 0.4);
    expect(mid.yeni?.opacity).toBeCloseTo(0.2);
    expect(mid.eski?.opacity).toBeCloseTo(0.6);
  });

  it('uçlarda tam olarak kaynak ve hedef sahneyi döner', () => {
    expect(interpolateState(from, to, 0)).toBe(from);
    expect(interpolateState(from, to, 1)).toBe(to);
    expect(interpolateState(from, to, -3)).toBe(from);
    expect(interpolateState(from, to, 7)).toBe(to);
  });
});

describe('easeInOutCubic', () => {
  it('0 ile 1 arasında kalır ve uçlarda sabittir', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    expect(easeInOutCubic(2)).toBe(1);
  });
});

describe('frameAt', () => {
  const states: SceneState[] = [{ p: { t: 0 } }, { p: { t: 1 } }];

  it('ilk adımda önceki sahne olmadığı için adımın kendisini gösterir', () => {
    expect(frameAt(states, initialPlayer())).toEqual({ p: { t: 0 } });
  });

  it('geçişin ortasında ara kareyi verir', () => {
    expect(frameAt(states, { step: 1, progress: 0.5, playing: true, held: 0 }).p?.t).toBeCloseTo(0.5);
  });

  it('olmayan adımda hata verir', () => {
    expect(() => frameAt(states, { step: 5, progress: 1, playing: false, held: 0 })).toThrow(RangeError);
  });
});
