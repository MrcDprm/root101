import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  experiment as buildExperiment,
  frameAt,
  lesson,
  MODES,
  outcome,
  SAFETY,
  TARGETS,
  ZAFIYETTARAMA_NARROW,
  ZAFIYETTARAMA_WIDE,
  type Mode,
  type Params,
  type Safety,
  type Stage,
  type Target,
} from '@/lib/zafiyettarama.ts';
import { zafiyetTaramaLabTexts } from '@/i18n/zafiyettarama-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import ZafiyetTaramaSahnesi, { ZAFIYETTARAMA_PARTS } from '../sahneler/ZafiyetTaramaSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: sunucu, rapor ve sonuç.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Zafiyet tarama konusunun oynatıcısı. Kişi tarama türünü, sunucunun durumunu ve güvenli kontrolleri seçer; benzetim
// taramayı yeniden oynatır.
export default function ZafiyetTaramaOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = zafiyetTaramaLabTexts[lang];
  const c = strings.controls;
  const [lessonStages] = useState(() => lesson().stages);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const stages = experiment?.stages ?? lessonStages;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const cardKey = useCardKey(timeline, experiment !== null, player.step, resume?.step);
  const now = clockOf(frame);
  const shown = frameAt(stages, now).stage;
  const p: Params = experiment?.p ?? shown.p;

  const start = (next: Params) => {
    if (experiment && next.mode === p.mode && next.target === p.target && next.safety === p.safety) return;
    const k = count + 1;
    const built = buildExperiment(next, `deney${k}-`);
    setCount(k);
    setExperiment({
      p: next,
      stages: built.stages,
      timeline: built.timeline,
      steps: built.timeline.steps.map((x, i) => {
        const t = built.texts[i];
        if (!t) return { id: x.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, strings.names, strings.and);
        return { id: x.id, baslik: r.baslik, metin: r.metin };
      }),
    });
    // Oynatma durur ve tarama adımı baştan oynar; deneyin hazırlık adımındaysak orada kalınır.
    const step = experiment ? player.step : 1;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (ZAFIYETTARAMA_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(ZAFIYETTARAMA_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = <T extends string>(label: string, options: readonly T[], value: T, name: (o: T) => string, choose: (o: T) => void) => (
    <>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} className="deney-dugme" onClick={() => choose(o)}>
            {name(o)}
          </button>
        ))}
      </div>
    </>
  );

  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Mode>(c.mode, MODES, p.mode, (x) => c.modes[x], (mode) => start({ ...p, mode }))}
      {radios<Target>(c.target, TARGETS, p.target, (x) => c.targets[x], (target) => start({ ...p, target }))}
      {radios<Safety>(c.safety, SAFETY, p.safety, (x) => c.safeties[x], (safety) => start({ ...p, safety }))}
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

  // Doğru bulgu, yanlış alarm ve kaçan zafiyet; servis çöktüyse kart bunu ayrıca, tablo hücrenin sonunda söyler.
  const summary = (q: Params, template: string, crashTemplate?: string) => {
    const o = outcome(q);
    return fill(o.crashed && crashTemplate ? crashTemplate : template, { t: o.truePos, f: o.falsePos, m: o.missed });
  };

  const card = ((): CardContent | null => {
    if (!active) return null;
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: outcome(p).crashed ? `${summary(p, c.now)} ${c.crashNote}` : summary(p, c.now),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'sonuclar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.rowCol}</th>
                  {SAFETY.map((safety) => (
                    <th key={safety} scope="col">
                      {`${c.safety}: ${c.safeties[safety]}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MODES.flatMap((mode) =>
                  TARGETS.map((target) => (
                    <tr key={`${mode}-${target}`}>
                      <th scope="row">{`${c.modes[mode]}, ${c.targets[target]}`}</th>
                      {SAFETY.map((safety) => (
                        <td key={safety}>{summary({ mode, target, safety }, c.cell, c.cellCrash)}</td>
                      ))}
                    </tr>
                  )),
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
      className={narrow ? 'oynatici zafiyettarama dar' : 'oynatici zafiyettarama'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <ZafiyetTaramaSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? ZAFIYETTARAMA_NARROW : ZAFIYETTARAMA_WIDE} labels={strings.scene} />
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
      selectKey={cardKey}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
