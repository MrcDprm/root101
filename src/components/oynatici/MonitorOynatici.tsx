import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  CHECKS,
  experiment as buildExperiment,
  frameAt,
  lesson,
  MONITOR_NARROW,
  MONITOR_WIDE,
  NEWCOMERS,
  NOTIFIES,
  outcomeOf,
  simulate,
  type Check,
  type Newcomer,
  type Notify,
  type Params,
  type Stage,
} from '@/lib/monitor.ts';
import { monitorLabTexts } from '@/i18n/monitor-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import MonitorSahnesi, { MONITOR_PARTS } from '../sahneler/MonitorSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: tüketici kodu, üretici kodu, monitör ve olay günlüğü.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Monitör konusunun oynatıcısı. Kişi koşulun if ya da while ile denetlenmesini, üreticinin signal ya da broadcast ile
// haber vermesini ve üçüncü bir tüketicinin araya girip girmediğini seçer; benzetim olayları baştan çalıştırır.
export default function MonitorOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = monitorLabTexts[lang];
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
    if (experiment && next.check === p.check && next.notify === p.notify && next.newcomer === p.newcomer) return;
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
    // Oynatma durur ve çalışma adımı baştan oynar; deneyin hazırlık adımındaysak orada kalınır.
    const step = experiment ? player.step : 1;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (MONITOR_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(MONITOR_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = <T extends string | number>(label: string, options: readonly T[], value: T, name: (o: T) => string, choose: (o: T) => void) => (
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
      {radios<Check>(c.check, CHECKS, p.check, (x) => c.checks[x], (check) => start({ ...p, check }))}
      {radios<Notify>(c.notify, NOTIFIES, p.notify, (x) => c.notifies[x], (notify) => start({ ...p, notify }))}
      {radios<Newcomer>(c.newcomer, NEWCOMERS, p.newcomer, (x) => c.newcomers[x], (newcomer) => start({ ...p, newcomer }))}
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

  // Sonuç: işi kim aldı, kaç uyanış boşa gitti ya da hangi tüketici boş kuyruktan almaya çalıştı.
  const cell = (x: Params) => {
    const r = simulate(x);
    return fill(c.cells[outcomeOf(r)], { t: (r.taker ?? 0) + 1, w: r.wasted, e: (r.failed ?? 0) + 1 });
  };

  const card = ((): CardContent | null => {
    if (!active) return null;
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: fill(c.now, { r: cell(p) }),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'ayarlar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.rowCol}</th>
                  {NOTIFIES.map((n) => (
                    <th key={n} scope="col">
                      {c.notifies[n]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CHECKS.flatMap((check) =>
                  NEWCOMERS.map((newcomer) => (
                    <tr key={`${check}-${newcomer}`}>
                      <th scope="row">{`${c.checks[check]}, ${c.newcomers[newcomer]}`}</th>
                      {NOTIFIES.map((notify) => (
                        <td key={notify}>{cell({ check, notify, newcomer })}</td>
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
      className={narrow ? 'oynatici monitor dar' : 'oynatici monitor'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <MonitorSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? MONITOR_NARROW : MONITOR_WIDE} labels={strings.scene} and={strings.and} />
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
