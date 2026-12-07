import type { Timeline } from '@root101/cekirdek';
import { useId, useRef, useState, type FormEvent } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  BIT_MS,
  byteBits,
  checkMessage,
  experiment as buildExperiment,
  frameAt,
  HABER_DEFAULT,
  HABER_NARROW,
  HABER_WIDE,
  hex,
  lesson,
  NOISES,
  receivedText,
  receiverLines,
  sameParams,
  senderLines,
  shown,
  type HaberParams,
  type HaberRun,
} from '@/lib/haberlesme.ts';
import { haberLabTexts } from '@/i18n/haberlesme-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import HaberlesmeSahnesi, { HABER_PARTS } from '../sahneler/HaberlesmeSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: kaynak, verici, kanal, gürültü, alıcı, hedef ve protokol.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: HaberParams;
  readonly run: HaberRun;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Haberleşme modeli konusunun oynatıcısı. Kişi kaynaktan mesajı, gürültü kaynağından kanaldaki gürültüyü değiştirir;
// benzetim bitleri, sinyali, ölçümleri ve metinleri yeniden üretir.
export default function HaberlesmeOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = haberLabTexts[lang];
  const c = strings.controls;
  const [lessonRun] = useState(() => lesson().run);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? HABER_DEFAULT;
  const run = experiment?.run ?? lessonRun;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState(params.message);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = useId();
  const now = clockOf(frame);
  const f = frameAt(run, now);
  const tx = f.tx;

  const start = (next: HaberParams) => {
    // Zaten seçili olan ayar deneyi yeniden kurmaz, oynatma da durmaz.
    if (sameParams(next, params)) return;
    const n = count + 1;
    const built = buildExperiment(next, `deney${n}-`);
    setCount(n);
    setExperiment({
      params: next,
      run: built.run,
      timeline: built.timeline,
      steps: built.timeline.steps.map((s, i) => {
        const t = built.texts[i];
        return { id: s.id, ...(t ? renderText(t, strings.steps, {}, strings.and) : { baslik: '', metin: '' }) };
      }),
    });
    // Kişi ayarları art arda değiştirebilsin diye oynatma durur; adımı korunur.
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(player.step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    setDraft(HABER_DEFAULT.message);
    setError(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = checkMessage(draft);
    if (!check.ok) {
      setError(fill(c.errors[check.code], { c: check.char ?? '' }));
      return;
    }
    setError(null);
    start({ ...params, message: draft });
  };

  const active = selected && (HABER_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(HABER_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const controls = (() => {
    if (active === 'kaynak')
      return (
        <form className="deney deneme" onSubmit={submit} noValidate aria-label={ui.labTry}>
          <label htmlFor={inputId}>{c.message}</label>
          <div className="satir">
            <input
              id={inputId}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            <button type="submit">{c.send}</button>
          </div>
          {error ? (
            <p className="hata" id={errorId} role="alert">
              {error}
            </p>
          ) : (
            <p className="ipucu">{c.messageHint}</p>
          )}
        </form>
      );
    if (active === 'gurultu')
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          <p className="deney-baslik">{c.noise}</p>
          <div className="deney-secenekler" role="radiogroup" aria-label={c.noise}>
            {NOISES.map((x) => (
              <button key={x} type="button" role="radio" aria-checked={params.noise === x} className="deney-dugme" onClick={() => start({ ...params, noise: x })}>
                {c.noiseNames[x]}
              </button>
            ))}
          </div>
        </div>
      );
    return undefined;
  })();

  const notice = experiment ? (
    <p className="deney-notu">
      <span>{ui.labRunning}</span>
      <button type="button" className="deney-dugme" onClick={backToLesson}>
        {ui.labBack}
      </button>
    </p>
  ) : undefined;

  const card = ((): CardContent | null => {
    if (!active) return null;
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    const and = (items: readonly string[]) => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${strings.and} ${items.at(-1)}`);
    switch (active) {
      case 'kaynak':
        return { ...base, extra: fill(c.sourceMsg, { msg: tx.params.message, n: tx.codes.length }) };
      case 'verici':
        return {
          ...base,
          extra: fill(c.senderBits, { list: and(tx.codes.map((x) => `${shown(x)} ${hex(x)} ${byteBits(x)}`)), bits: tx.bits.length, ms: tx.bits.length * BIT_MS }),
        };
      case 'gurultu':
        return { ...base, extra: c.noiseText[tx.params.noise] };
      case 'alici':
        return { ...base, extra: tx.errors.length === 0 ? c.receiverOk : fill(c.receiverErr, { list: and(tx.errors.map((i) => String(i + 1))) }) };
      case 'hedef':
        return { ...base, extra: f.decoded === tx.codes.length ? fill(c.destMsg, { got: receivedText(tx) }) : c.destWait };
      default:
        return base;
    }
  })();

  // Terminal, alıcı ya da hedef seçiliyse alıcıdaki baytları, değilse vericide mesajın bitlerini gösterir.
  const atReceiver = active === 'alici' || active === 'hedef';
  const tabs: Tab[] = [
    {
      id: 'terminal',
      label: ui.terminal,
      node: (
        <TerminalPaneli
          term={{ id: 'terminal', title: atReceiver ? strings.scene.alici : strings.scene.verici, lines: atReceiver ? receiverLines(f) : senderLines(f), highlight: -1 }}
          ui={ui}
        />
      ),
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici haberlesme dar' : 'oynatici haberlesme'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <HaberlesmeSahnesi run={run} now={now} selection={selection} title={sceneTitle} layout={narrow ? HABER_NARROW : HABER_WIDE} labels={strings.scene} />
        </div>
      }
      card={card ? <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} controls={controls} /> : <p className="ipucu secim-ipucu">{strings.hint}</p>}
      notice={notice}
      step={steps[player.step]}
      player={player}
      dispatch={dispatch}
      steps={steps}
      heading={extras.heading}
      selectedId={active}
      // Her deney yeni bir anahtar verir; telefonda adım sayısı değişse de ayarların kartı açık kalır.
      selectKey={count}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
