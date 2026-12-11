import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  APPS,
  experiment as buildExperiment,
  frameAt,
  ISLETIM_NARROW,
  ISLETIM_WIDE,
  lesson,
  REQUESTS,
  result,
  type App,
  type Params,
  type Request,
  type Stage,
} from '@/lib/isletim.ts';
import { isletimLabTexts } from '@/i18n/isletim-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import IsletimSahnesi, { ISLETIM_PARTS } from '../sahneler/IsletimSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: uygulamalar, işletim sistemi ve donanım.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

const JOBS = ['soyutlama', 'paylasim', 'koruma'] as const;

// İşletim sistemi ne yapar konusunun oynatıcısı. Kişi isteyen uygulamayı, isteği ve işletim sisteminin olup olmadığını
// seçer; benzetim isteği yeniden oynatır.
export default function IsletimOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = isletimLabTexts[lang];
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
    if (experiment && next.app === p.app && next.req === p.req && next.os === p.os) return;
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
    // Oynatma durur ve istek adımı baştan oynar; deneyin hazırlık adımındaysak orada kalınır.
    const step = experiment ? player.step : 1;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (ISLETIM_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(ISLETIM_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const reqName = (r: Request) => strings.scene.requests[r];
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
      {radios<App>(c.app, APPS, p.app, (x) => strings.scene.apps[x], (app) => start({ ...p, app }))}
      {radios<Request>(c.req, REQUESTS, p.req, (x) => reqName(x), (req) => start({ ...p, req }))}
      <p className="deney-baslik">{c.os}</p>
      <div className="deney-secenekler" role="group" aria-label={c.os}>
        <button type="button" role="checkbox" aria-checked={p.os} className="deney-dugme" onClick={() => start({ ...p, os: !p.os })}>
          {c.osOn}
        </button>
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
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: fill(c.now, { q: reqName(p.req), r: strings.scene.results[result(p)] }),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'isler',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.jobCol}</th>
                  <th scope="col">{c.partCol}</th>
                  <th scope="col">{c.exampleCol}</th>
                </tr>
              </thead>
              <tbody>
                {JOBS.map((j) => (
                  <tr key={j}>
                    <th scope="row">{c.jobs[j]}</th>
                    <td>{c.parts[j]}</td>
                    <td>{c.examples[j]}</td>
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
      className={narrow ? 'oynatici isletim dar' : 'oynatici isletim'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <IsletimSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? ISLETIM_NARROW : ISLETIM_WIDE} labels={strings.scene} />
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
