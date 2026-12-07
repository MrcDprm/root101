import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import { AG_NARROW, AG_WIDE, DEFAULT_TARGET, delayText, distanceText, experiment as buildExperiment, frameAt, lesson, segmentMs, TARGETS, type AgRun, type Target } from '@/lib/agturleri.ts';
import { agLabTexts } from '@/i18n/agturleri-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import AgSahnesi, { AG_PARTS } from '../sahneler/AgSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: dört ağ türü, hedef ve cihazlar.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly target: Target;
  readonly run: AgRun;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Ağ türleri konusunun oynatıcısı. Kişi telefonun mesajının hedefini değiştirir; benzetim yolun geçtiği ağları, adımları
// ve metinleri yeniden üretir. Yol kısalıp uzadıkça adım sayısı da değişir.
export default function AgOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = agLabTexts[lang];
  const c = strings.controls;
  const [lessonRun] = useState(() => lesson().run);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const target = experiment?.target ?? DEFAULT_TARGET;
  const run = experiment?.run ?? lessonRun;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const f = frameAt(run, now);

  const start = (next: Target) => {
    // Zaten seçili olan hedef deneyi yeniden kurmaz, oynatma da durmaz.
    if (next === target) return;
    const n = count + 1;
    const built = buildExperiment(next, `deney${n}-`);
    setCount(n);
    setExperiment({
      target: next,
      run: built.run,
      timeline: built.timeline,
      steps: built.timeline.steps.map((s, i) => {
        const t = built.texts[i];
        if (!t) return { id: s.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, strings.places, strings.and);
        return { id: s.id, baslik: r.baslik, metin: localNumbers(r.metin, lang) };
      }),
    });
    // Yeni yol çizilsin diye oynatma durur; adım yeni yolun sınırına çekilir.
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(player.step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (AG_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(AG_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const controls =
    active === 'hedef' || active === 'telefon' ? (
      <div className="deney" role="group" aria-label={ui.labTry}>
        <p className="deney-baslik">{c.target}</p>
        <div className="deney-secenekler" role="radiogroup" aria-label={c.target}>
          {TARGETS.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={target === t} className="deney-dugme" onClick={() => start(t)}>
              {strings.scene.targets[t]}
            </button>
          ))}
        </div>
      </div>
    ) : undefined;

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
    if (active === 'hedef' || active === 'telefon') return { ...base, extra: fill(c.targetNow, { target: strings.scene.targets[run.target], count: run.route.length }) };
    return base;
  })();

  // Yol tablosu: geçilen her ağın türü, teknolojisi, sahibi, uzunluğu ve yayılma süresi.
  const rows = run.route.slice(0, f.done);
  const tabs: Tab[] = [
    {
      id: 'yol',
      label: c.table,
      empty: rows.length === 0,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  {(['kind', 'tech', 'owner', 'dist', 'delay'] as const).map((k) => (
                    <th key={k} scope="col">
                      {c.cols[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5}>{c.empty}</td>
                  </tr>
                ) : (
                  rows.map((s, i) => (
                    <tr key={i}>
                      <th scope="row">{s.kind.toUpperCase()}</th>
                      <td>{s.techs.map((t) => c.techs[t]).join(', ')}</td>
                      <td>{c.owners[s.owner]}</td>
                      <td className="mono">{localNumbers(distanceText(s.meters), lang)}</td>
                      <td className="mono">{localNumbers(delayText(segmentMs(s)), lang)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ),
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici agturleri dar' : 'oynatici agturleri'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <AgSahnesi run={run} now={now} selection={selection} title={sceneTitle} layout={narrow ? AG_NARROW : AG_WIDE} labels={strings.scene} />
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
