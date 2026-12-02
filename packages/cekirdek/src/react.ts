import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent } from 'react';
import { frameAt } from './index.ts';
import { DEFAULT_DURATION, initialPlayer, keyAction, playerReducer, type PlayerAction, type PlayerConfig } from './player.ts';
import { initialQuiz, quizReducer, quizResult, workedView } from './sinav.ts';
import { resolveStates } from './state.ts';
import type { SceneState, Timeline } from './types.ts';

// React kancaları: çekirdeğin saf fonksiyonlarını bir bileşene bağlar. Hiçbiri bir şey çizmez.

// Kendiliğinden oynarken bir adımın sonucu ekranda bu kadar kalır; metni okumaya zaman tanır.
export const HOLD_MS = 2800;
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

export interface StepPlayerOptions {
  readonly holdMs?: number;
  // Zaman çizelgesi değişince oynatıcının gideceği adım. Örneğin kullanıcı dersin ortasında kendi deneyini
  // başlatınca yeni adımlar o adımdan sonra eklenir ve oynatıcı onlardan oynamaya devam eder.
  // Verilmezse oynatıcı baştan başlar.
  readonly resume?: { readonly step: number; readonly play: boolean } | null;
}

// Adım oynatıcısının bütün mantığı: durumlar, oynatma, animasyon döngüsü ve klavye.
// Zaman çizelgesi değişince, örneğin kullanıcı yeni girdiyle hesaplatınca, oynatıcı baştan başlar.
// Hareketi azaltma ayarı açıksa geçişler animasyonsuz olur.
export function useStepPlayer(timeline: Timeline, options: StepPlayerOptions = {}) {
  const states = useMemo(() => resolveStates(timeline), [timeline]);
  const reduced = usePrefersReducedMotion();
  const holdMs = options.holdMs ?? HOLD_MS;
  const config: PlayerConfig = useMemo(
    () => ({
      stepCount: states.length,
      durations: timeline.steps.map((s) => s.duration ?? DEFAULT_DURATION),
      holdMs,
      instant: reduced,
    }),
    [states.length, timeline.steps, holdMs, reduced],
  );
  const configRef = useRef(config);
  configRef.current = config;

  const [player, setPlayer] = useState(initialPlayer);
  const dispatch = useCallback((a: PlayerAction) => setPlayer((s) => playerReducer(s, a, configRef.current)), []);

  const firstTimeline = useRef(timeline);
  const resumeRef = useRef(options.resume);
  resumeRef.current = options.resume;
  useEffect(() => {
    if (firstTimeline.current === timeline) return;
    const resume = resumeRef.current;
    setPlayer(resume ? { step: resume.step, progress: configRef.current.instant ? 1 : 0, playing: resume.play, held: 0 } : initialPlayer());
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

  // Boşluk yalnızca oynatıcının kendisine odaklanılmışken oynatır; içindeki bir düğmeye basmayı engellemez.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const action = keyAction(e.key);
    if (!action || (e.key === ' ' && e.target !== e.currentTarget)) return;
    dispatch(action);
    e.preventDefault();
  };

  return { states, player: safe, dispatch, frame, onKeyDown };
}

// Çoktan seçmeli tek bir soru.
export function useQuizQuestion(correct: number) {
  const [state, dispatch] = useReducer(quizReducer, undefined, initialQuiz);
  return {
    choice: state.choice,
    missingChoice: state.missingChoice,
    result: quizResult(state, correct),
    choose: (choice: number) => dispatch({ type: 'choose', choice }),
    check: () => dispatch({ type: 'check' }),
  };
}

// Çözümlü soru: her basışta bir sonraki adım, en sonda cevap açılır.
export function useWorkedSolution(stepCount: number) {
  const [shown, setShown] = useState(0);
  return { ...workedView(shown, stepCount), reveal: () => setShown((n) => Math.min(n + 1, stepCount + 1)), restart: () => setShown(0) };
}

export type BuildResult<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

// Kendin dene kutusu: kullanıcı yazar, gönderince girdi denenir. Geçerliyse sonuç değişir,
// geçersizse önceki sonuç kalır ve hata gösterilir. Yazmaya devam edince hata kalkar.
export function useInputBox<T, E>(initial: string, build: (input: string) => BuildResult<T, E>) {
  const [draft, setDraftState] = useState(initial);
  const [committed, setCommitted] = useState(initial);
  const [error, setError] = useState<E | null>(null);
  const buildRef = useRef(build);
  buildRef.current = build;
  const result = useMemo(() => {
    const r = buildRef.current(committed);
    if (!r.ok) throw new Error(`Başlangıç girdisi geçersiz: ${committed}`);
    return r.value;
  }, [committed]);
  const setDraft = (next: string) => {
    setDraftState(next);
    setError(null);
  };
  const submit = () => {
    const r = build(draft);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    setError(null);
    setCommitted(draft.trim());
    return true;
  };
  // Girdiyi kutuya yazıp hemen dener; örneğin sahnede bir bite tıklayınca yapılan değişiklik böyle gelir.
  const apply = (next: string) => {
    if (!build(next).ok) return false;
    setDraftState(next);
    setError(null);
    setCommitted(next.trim());
    return true;
  };
  return { draft, setDraft, committed, error, result, submit, apply };
}
