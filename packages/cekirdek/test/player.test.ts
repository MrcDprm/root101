import { describe, expect, it } from 'vitest';
import { initialPlayer, playerReducer, type PlayerAction, type PlayerConfig, type PlayerState } from '../src/index.ts';

const config: PlayerConfig = { stepCount: 3, durations: [0, 1000, 500], holdMs: 700, instant: false };
const run = (s: PlayerState, ...actions: PlayerAction[]) =>
  actions.reduce((acc, a) => playerReducer(acc, a, config), s);

describe('playerReducer', () => {
  it('kendiliğinden oynamaz, ilk adım tamamlanmış görünür', () => {
    expect(initialPlayer()).toEqual({ step: 0, progress: 1, playing: false, held: 0 });
  });

  it('ileri gidince yeni adımın geçişi baştan başlar', () => {
    expect(run(initialPlayer(), { type: 'next' })).toMatchObject({ step: 1, progress: 0 });
  });

  it('son adımdan ileri, ilk adımdan geri gidilmez', () => {
    expect(run(initialPlayer(), { type: 'prev' }).step).toBe(0);
    expect(run(initialPlayer(), { type: 'goto', step: 2 }, { type: 'next' })).toMatchObject({ step: 2, progress: 1 });
  });

  it('geri gitmek ve adıma atlamak animasyonsuzdur ve oynatmayı durdurur', () => {
    const playing = run(initialPlayer(), { type: 'play' }, { type: 'next' });
    expect(run(playing, { type: 'prev' })).toEqual({ step: 0, progress: 1, playing: false, held: 0 });
    expect(run(playing, { type: 'goto', step: 2 })).toEqual({ step: 2, progress: 1, playing: false, held: 0 });
  });

  it('geçersiz adım numarasını sınırlar', () => {
    expect(run(initialPlayer(), { type: 'goto', step: 99 }).step).toBe(2);
    expect(run(initialPlayer(), { type: 'goto', step: -4 }).step).toBe(0);
    expect(run(initialPlayer(), { type: 'goto', step: Number.NaN }).step).toBe(0);
    expect(run(initialPlayer(), { type: 'goto', step: 1.7 }).step).toBe(1);
  });

  it('zaman geçtikçe geçiş ilerler ve 1de durur', () => {
    const s = run(initialPlayer(), { type: 'next' }, { type: 'tick', ms: 250 });
    expect(s.progress).toBeCloseTo(0.25);
    expect(run(s, { type: 'tick', ms: 5000 }).progress).toBe(1);
  });

  it('sıfır, negatif ya da sayı olmayan zaman adımını yok sayar', () => {
    const s = run(initialPlayer(), { type: 'next' });
    expect(run(s, { type: 'tick', ms: 0 })).toBe(s);
    expect(run(s, { type: 'tick', ms: -10 })).toBe(s);
    expect(run(s, { type: 'tick', ms: Number.NaN })).toBe(s);
  });

  it('oynarken bekleme süresi dolunca sonraki adıma geçer, son adımda durur', () => {
    let s = run(initialPlayer(), { type: 'play' }, { type: 'tick', ms: 600 });
    expect(s.step).toBe(0);
    s = run(s, { type: 'tick', ms: 100 });
    expect(s).toMatchObject({ step: 1, progress: 0, playing: true });
    s = run(s, { type: 'tick', ms: 1000 }, { type: 'tick', ms: 700 }, { type: 'tick', ms: 500 });
    expect(s).toMatchObject({ step: 2, progress: 1, playing: true });
    s = run(s, { type: 'tick', ms: 16 });
    expect(s.playing).toBe(false);
  });

  it('durdurulmuşken geçiş biter ama sonraki adıma geçilmez', () => {
    const s = run(initialPlayer(), { type: 'next' }, { type: 'tick', ms: 5000 }, { type: 'tick', ms: 5000 });
    expect(s).toMatchObject({ step: 1, progress: 1, playing: false });
  });

  it('sonda oynat denince baştan başlar', () => {
    const end = run(initialPlayer(), { type: 'goto', step: 2 });
    expect(run(end, { type: 'play' })).toMatchObject({ step: 0, playing: true });
  });

  it('toggle oynatma durumunu çevirir', () => {
    const s = run(initialPlayer(), { type: 'toggle' });
    expect(s.playing).toBe(true);
    expect(run(s, { type: 'toggle' }).playing).toBe(false);
  });

  it('hareketi azaltma açıkken geçiş beklemeden tamamlanır', () => {
    const instant: PlayerConfig = { ...config, instant: true };
    expect(playerReducer(initialPlayer(), { type: 'next' }, instant)).toMatchObject({ step: 1, progress: 1 });
  });

  it('süresi sıfır olan adım ilk zaman adımında tamamlanır', () => {
    const zero: PlayerConfig = { ...config, durations: [0, 0, 0] };
    const s = playerReducer(playerReducer(initialPlayer(), { type: 'next' }, zero), { type: 'tick', ms: 16 }, zero);
    expect(s.progress).toBe(1);
  });
});
