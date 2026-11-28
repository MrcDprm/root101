import {
  DEFAULT_DURATION,
  frameAt,
  initialPlayer,
  playerReducer,
  resolveStates,
  type PlayerAction,
  type PlayerConfig,
  type SceneState,
  type Timeline,
} from '@root101/cekirdek';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { NARROW_WIDTH } from '@/lib/odak.ts';

// Kendiliğinden oynarken bir adımın sonucu ekranda bu kadar kalır; metni okumaya zaman tanır.
const HOLD_MS = 2800;
// Sekme arka plandayken gelen uzun aralıklar tek seferde birkaç adım atlatmasın.
const MAX_TICK_MS = 100;

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

// Oynatıcı dar bir alana sığıyorsa, örneğin telefonda.
export function useNarrow(ref: { current: HTMLElement | null }): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setNarrow((entry?.contentRect.width ?? Infinity) < NARROW_WIDTH));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return narrow;
}

// Adım oynatıcısının ortak mantığı: durumlar, oynatma, animasyon döngüsü ve klavye.
// Zaman çizelgesi değişince, örneğin kendin dene bölümünde yeni girdiyle, oynatıcı baştan başlar.
export function useStepPlayer(timeline: Timeline) {
  const states = useMemo(() => resolveStates(timeline), [timeline]);
  const reduced = usePrefersReducedMotion();
  const config: PlayerConfig = useMemo(
    () => ({
      stepCount: states.length,
      durations: timeline.steps.map((s) => s.duration ?? DEFAULT_DURATION),
      holdMs: HOLD_MS,
      instant: reduced,
    }),
    [states.length, timeline.steps, reduced],
  );
  const configRef = useRef(config);
  configRef.current = config;

  const [player, setPlayer] = useState(initialPlayer);
  const dispatch = useCallback((a: PlayerAction) => setPlayer((s) => playerReducer(s, a, configRef.current)), []);

  const firstTimeline = useRef(timeline);
  useEffect(() => {
    if (firstTimeline.current !== timeline) setPlayer(initialPlayer());
  }, [timeline]);

  const animating = player.playing || player.progress < 1;
  useEffect(() => {
    if (!animating) return;
    let last = performance.now();
    let id = requestAnimationFrame(function loop(now) {
      dispatch({ type: 'tick', ms: Math.min(now - last, MAX_TICK_MS) });
      last = now;
      id = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(id);
  }, [animating, dispatch]);

  // Adım sayısı değiştiyse eski oynatıcı durumu bir an geçersiz olabilir; son adıma sınırlanır.
  const safe = player.step < states.length ? player : { ...player, step: states.length - 1, progress: 1 };
  const frame: SceneState = frameAt(states, safe);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') dispatch({ type: 'next' });
    else if (e.key === 'ArrowLeft') dispatch({ type: 'prev' });
    else if (e.key === ' ' && e.target === e.currentTarget) dispatch({ type: 'toggle' });
    else return;
    e.preventDefault();
  };

  return { states, player: safe, dispatch, frame, onKeyDown };
}
