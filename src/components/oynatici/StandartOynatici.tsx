import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  CONTROLS,
  effectOf,
  experiment as buildExperiment,
  frameAt,
  INCIDENTS,
  lesson,
  STANDART_NARROW,
  STANDART_WIDE,
  type Control,
  type Incident,
  type Params,
  type Stage,
} from '@/lib/standart.ts';
import { standartLabTexts } from '@/i18n/standart-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import StandartSahnesi, { STANDART_PARTS } from '../sahneler/StandartSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: döngü, kontroller ve olay kaydı.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Güvenlik standartları konusunun oynatıcısı. Kişi bir olay ve Önlem al adımında eklenecek kontrolü seçer; bir sonraki
// Kontrol et adımında olayın zararının önlendi mi, azaldı mı, sürdü mü olduğu ve her kontrolün etkisi görünür.
export default function StandartOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = standartLabTexts[lang];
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
  const p: Params = experiment?.p ?? frameAt(stages, now).stage.p;

  const start = (next: Params) => {
    if (experiment && next.incident === p.incident && next.control === p.control) return;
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
    // Oynatma durur. Deney sürüyorsa aynı adımdan, dersten geçerken sonuçtan sürer.
    dispatch({ type: 'pause' });
    setResume({ step: experiment ? player.step : 2, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (STANDART_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(STANDART_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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
      {radios<Incident>(c.incident, INCIDENTS, p.incident, (x) => strings.scene.incidents[x], (incident) => start({ ...p, incident }))}
      {radios<Control>(c.control, CONTROLS, p.control, (x) => strings.names[`c-${x}`], (control) => start({ ...p, control }))}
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
    const extra = fill(c.now, { e: c.effects[effectOf(p.incident, p.control)] });
    return { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '', extra };
  })();

  const tabs: Tab[] = [
    {
      id: 'standartlar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.name}</th>
                  <th scope="col">{c.cols.what}</th>
                  <th scope="col">{c.cols.cert}</th>
                </tr>
              </thead>
              <tbody>
                {c.rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    <td>{r.what}</td>
                    <td>{r.cert}</td>
                  </tr>
                ))}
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
      className={narrow ? 'oynatici standart dar' : 'oynatici standart'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <StandartSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? STANDART_NARROW : STANDART_WIDE}
            labels={strings.scene}
          />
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
