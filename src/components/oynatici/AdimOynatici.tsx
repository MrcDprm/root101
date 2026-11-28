import {
  DEFAULT_DURATION,
  easeInOutCubic,
  frameAt,
  initialPlayer,
  playerReducer,
  resolveStates,
  type PlayerAction,
  type PlayerConfig,
  type Timeline,
} from '@root101/cekirdek';
import { Scene, type SceneSpec } from '@root101/cizim';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { currentFrameRef, frameToScene, macRows, terminals } from '@/lib/ag.ts';
import { lerpRect, NARROW_WIDTH, stepFocusRects, tagScaleFor } from '@/lib/odak.ts';
import type { FrameView } from '@/lib/cerceve.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import WiresharkPaneli from './WiresharkPaneli.tsx';

export interface StepText {
  readonly id: string;
  readonly baslik: string;
  readonly metin: string;
}

interface Props {
  readonly scene: SceneSpec;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Konunun çerçeveleri; boşsa Wireshark paneli gösterilmez.
  readonly frames?: Readonly<Record<string, FrameView>>;
}

// Kendiliğinden oynarken bir adımın sonucu ekranda bu kadar kalır; metni okumaya zaman tanır.
const HOLD_MS = 2800;
// Sekme arka plandayken gelen uzun aralıklar tek seferde birkaç adım atlatmasın.
const MAX_TICK_MS = 100;

function usePrefersReducedMotion(): boolean {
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

// Oynatıcı dar bir alana sığıyorsa, örneğin telefonda, kamera adımın cihazlarına yaklaşır.
function useNarrow(ref: { current: HTMLElement | null }): boolean {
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

export default function AdimOynatici({ scene, timeline, steps, ui, sceneTitle, frames = {} }: Props) {
  const states = useMemo(() => resolveStates(timeline), [timeline]);
  const focus = useMemo(() => stepFocusRects(scene, timeline), [scene, timeline]);
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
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

  const frame = frameAt(states, player);
  const spec = frameToScene(scene, frame);
  const rows = macRows(frame);
  const terms = terminals(frame);
  const hasMacTable = useMemo(() => states.some((s) => macRows(s).length > 0), [states]);
  const current = steps[player.step];
  const counter = fill(ui.stepOf, { n: player.step + 1, total: states.length });
  const frameRef = currentFrameRef(frame);
  const target = focus[player.step];
  const view =
    narrow && target ? lerpRect(focus[player.step - 1] ?? target, target, easeInOutCubic(player.progress)) : undefined;
  const hasFrames = Object.keys(frames).length > 0;

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight') dispatch({ type: 'next' });
    else if (e.key === 'ArrowLeft') dispatch({ type: 'prev' });
    else if (e.key === ' ' && e.target === e.currentTarget) dispatch({ type: 'toggle' });
    else return;
    e.preventDefault();
  };

  return (
    <section ref={rootRef} className={narrow ? 'oynatici dar' : 'oynatici'} tabIndex={0} onKeyDown={onKeyDown} aria-label={sceneTitle}>
      <div className="sahne">
        <Scene spec={spec} title={sceneTitle} view={view} tagScale={view ? tagScaleFor(view.width) : 1} />
      </div>

      <div className="aciklama" aria-live="polite">
        <h2>{current?.baslik}</h2>
        <p>{current?.metin}</p>
      </div>

      <div className="kontroller">
        <button type="button" onClick={() => dispatch({ type: 'prev' })} aria-label={ui.previous} disabled={player.step === 0}>
          ←
        </button>
        <button type="button" className="oynat" onClick={() => dispatch({ type: 'toggle' })} aria-pressed={player.playing}>
          {player.playing ? ui.pause : ui.play}
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'next' })}
          aria-label={ui.next}
          disabled={player.step === states.length - 1}
        >
          →
        </button>
        <ol className="adim-cubugu" aria-label={ui.steps}>
          {steps.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                className={i < player.step ? 'gecildi' : undefined}
                aria-current={i === player.step ? 'step' : undefined}
                aria-label={`${i + 1}. ${s.baslik}`}
                onClick={() => dispatch({ type: 'goto', step: i })}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
        <span className="sayac">{counter}</span>
      </div>

      <div className="paneller">
        {hasMacTable && (
          <div className="panel">
            <h3>{ui.macTable}</h3>
            <table>
              <thead>
                <tr>
                  <th scope="col">{ui.port}</th>
                  <th scope="col">{ui.macAddress}</th>
                  <th scope="col">{ui.device}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={3}>{ui.emptyTable}</td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.port}>
                      <td>{r.port}</td>
                      <td className="mono">{r.mac}</td>
                      <td>{r.device}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        {terms.map((t) => (
          <div className="panel terminal" key={t.id}>
            <h3>
              {ui.terminal} {t.title}
            </h3>
            <pre>
              {t.lines.map((line, i) => (
                <span key={i} className={i === t.highlight ? 'vurgu' : undefined}>
                  {line}
                  {'\n'}
                </span>
              ))}
            </pre>
          </div>
        ))}
        {hasFrames && <WiresharkPaneli frame={frameRef ? frames[frameRef] : undefined} ui={ui} />}
      </div>
      <p className="ipucu">{ui.keyboardHint}</p>
    </section>
  );
}
