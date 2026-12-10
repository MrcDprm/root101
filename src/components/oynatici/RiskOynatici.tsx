import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  decisionOf,
  experiment as buildExperiment,
  frameAt,
  lesson,
  residual,
  risk,
  RISK_NARROW,
  RISK_WIDE,
  SCENARIOS,
  SCORES,
  THRESHOLDS,
  type Params,
  type Scenario,
  type Score,
  type Stage,
  type Threshold,
} from '@/lib/risk.ts';
import { riskLabTexts } from '@/i18n/risk-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import RiskSahnesi, { BAND_COLORS, RISK_PARTS } from '../sahneler/RiskSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: üç senaryo, matris ve kabul eşiği.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Bantların puan aralıkları; tablo sekmesi bunu gösterir.
const BAND_ROWS = [
  { band: 'dusuk', range: '1-4' },
  { band: 'orta', range: '5-9' },
  { band: 'yuksek', range: '10-16' },
  { band: 'kritik', range: '20-25' },
] as const;

// Tehdit, zafiyet ve risk konusunun oynatıcısı. Kişi bir senaryonun olasılığını, etkisini ve önlemini, ayrıca kabul
// eşiğini değiştirir; benzetim riskleri, kalan riskleri ve kararları yeniden hesaplar.
export default function RiskOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = riskLabTexts[lang];
  const c = strings.controls;
  const [lessonStages] = useState(() => lesson().stages);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const [editing, setEditing] = useState<Scenario>('fidye');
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
    // Oynatma durur. Önlem ya da karar adımındayken deney aynı adımdan, değilse matristen sürer.
    const step = experiment ? player.step : shown.show === 'karar' ? 2 : shown.show === 'onlem' ? 1 : 0;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (RISK_PARTS as readonly string[]).includes(selected) ? selected : null;
  const cardPart = active && (SCENARIOS as readonly string[]).includes(active) ? (active as Scenario) : null;
  const target: Scenario = cardPart ?? editing;
  const selection = {
    selected: active,
    names: Object.fromEntries(RISK_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const rate = (change: { l?: Score; i?: Score }) => {
    const r = p.ratings[target];
    const next = { l: change.l ?? r.l, i: change.i ?? r.i };
    if (next.l === r.l && next.i === r.i && experiment) return;
    start({ ...p, ratings: { ...p.ratings, [target]: next } });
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

  // Kartlar kendi senaryosunu açar; matris ve eşik önce senaryo seçtirir. Hepsinde kabul eşiği de değişir.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {!cardPart && radios<Scenario>(c.scenario, SCENARIOS, editing, (s) => strings.scene.threats[s], setEditing)}
      {radios<Score>(c.likelihood, SCORES, p.ratings[target].l, (x) => `${x}`, (l) => rate({ l }))}
      {radios<Score>(c.impact, SCORES, p.ratings[target].i, (x) => `${x}`, (i) => rate({ i }))}
      <p className="deney-baslik">{c.control}</p>
      <div className="deney-secenekler" role="group" aria-label={c.control}>
        <button
          type="button"
          role="checkbox"
          aria-checked={p.controls[target]}
          className="deney-dugme"
          onClick={() => start({ ...p, controls: { ...p.controls, [target]: !p.controls[target] } })}
        >
          {strings.scene.controls[target]}
        </button>
      </div>
      {radios<Threshold>(c.threshold, THRESHOLDS, p.threshold, (x) => `${x}`, (threshold) => threshold !== p.threshold && start({ ...p, threshold }))}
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
      extra: fill(c.now, {
        s: strings.scene.threats[target],
        r0: risk(p.ratings[target]),
        r1: risk(residual(target, p)),
        d: c.decisions[decisionOf(target, p)],
      }),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'bantlar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.band}</th>
                  <th scope="col">{c.cols.range}</th>
                </tr>
              </thead>
              <tbody>
                {BAND_ROWS.map((r) => (
                  <tr key={r.band}>
                    <th scope="row" style={{ color: BAND_COLORS[r.band].ink }}>
                      {strings.scene.bands[r.band]}
                    </th>
                    <td className="mono">{r.range}</td>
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
      className={narrow ? 'oynatici risk dar' : 'oynatici risk'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <RiskSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? RISK_NARROW : RISK_WIDE} labels={strings.scene} />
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
