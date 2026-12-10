import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  decide,
  ERISIM_NARROW,
  ERISIM_WIDE,
  experiment as buildExperiment,
  frameAt,
  lesson,
  LEVELS,
  MODELS,
  PLACES,
  TIMES,
  USERS,
  type Level,
  type Model,
  type Params,
  type Place,
  type Stage,
  type Time,
} from '@/lib/erisim.ts';
import { erisimLabTexts } from '@/i18n/erisim-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import ErisimSahnesi, { ERISIM_PARTS } from '../sahneler/ErisimSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: model düğmeleri, dosya, kural ve üç kişi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Erişim kontrol modelleri konusunun oynatıcısı. Kişi modeli ve o modelin ayarını seçer: DAC'te paylaşımı, MAC'te
// dosyanın etiketini, RBAC'te Ece'nin rolünü, ABAC'te ayrıca saati ve yeri. Benzetim üç kişinin kararlarını yeniden verir.
export default function ErisimOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = erisimLabTexts[lang];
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
    if (experiment && JSON.stringify(next) === JSON.stringify(p)) return;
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
    // Oynatma durur. Deney sürüyorsa aynı adımdan, dersten geçerken kararlardan sürer.
    dispatch({ type: 'pause' });
    setResume({ step: experiment ? player.step : 1, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (ERISIM_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(ERISIM_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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
  const toggle = (label: string, on: boolean, text: string, flip: () => void) => (
    <>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="group" aria-label={label}>
        <button type="button" role="checkbox" aria-checked={on} className="deney-dugme" onClick={flip}>
          {text}
        </button>
      </div>
    </>
  );

  // Model her zaman seçilir; altında yalnız o modelin ayarı çıkar.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Model>(c.model, MODELS, p.model, (m) => strings.scene.models[m], (model) => start({ ...p, model }))}
      {p.model === 'dac' && toggle(c.share, p.share, c.shareOn, () => start({ ...p, share: !p.share }))}
      {p.model === 'mac' && radios<Level>(c.label, LEVELS, p.label, (l) => strings.scene.levels[l], (label) => start({ ...p, label }))}
      {(p.model === 'rbac' || p.model === 'abac') && toggle(c.promote, p.promote, c.promoteOn, () => start({ ...p, promote: !p.promote }))}
      {p.model === 'abac' && radios<Time>(c.time, TIMES, p.time, (t) => strings.scene.times[t], (time) => start({ ...p, time }))}
      {p.model === 'abac' && radios<Place>(c.place, PLACES, p.place, (y) => strings.scene.places[y], (place) => start({ ...p, place }))}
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

  const decisions = USERS.map((u) => decide(p, u));
  const card = ((): CardContent | null => {
    if (!active) return null;
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: fill(c.now, { r: decisions.filter((d) => d.read).length, w: decisions.filter((d) => d.write).length }),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'modeller',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.model}</th>
                  <th scope="col">{c.cols.who}</th>
                  <th scope="col">{c.cols.example}</th>
                </tr>
              </thead>
              <tbody>
                {MODELS.map((m) => (
                  <tr key={m}>
                    <th scope="row">{strings.scene.models[m]}</th>
                    <td>{c.rows[m].who}</td>
                    <td>{c.rows[m].example}</td>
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
      className={narrow ? 'oynatici erisim dar' : 'oynatici erisim'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <ErisimSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? ERISIM_NARROW : ERISIM_WIDE} labels={strings.scene} />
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
