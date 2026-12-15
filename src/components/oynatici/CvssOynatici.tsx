import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  CVSS_NARROW,
  CVSS_WIDE,
  EXAMPLES,
  exampleOf,
  experiment as buildExperiment,
  EXPLOIT_METRICS,
  frameAt,
  IMPACT_METRICS,
  lesson,
  METRIC_VALUES,
  oneDecimal,
  sameVector,
  score,
  vectorString,
  type Metric,
  type Stage,
  type Vector,
} from '@/lib/cvss.ts';
import { cvssLabTexts } from '@/i18n/cvss-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import CvssSahnesi, { CVSS_PARTS } from '../sahneler/CvssSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: kayıt, sömürülebilirlik, etki ve puan.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly v: Vector;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// CVE ve CVSS konusunun oynatıcısı. Kişi bir örnek zafiyet seçer ya da sekiz ölçütü tek tek değiştirir; benzetim
// temel puanı yeniden hesaplar.
export default function CvssOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = cvssLabTexts[lang];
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
  const vec: Vector = experiment?.v ?? shown.v;

  const start = (next: Vector) => {
    if (experiment && sameVector(next, vec)) return;
    const k = count + 1;
    const built = buildExperiment(next, `deney${k}-`);
    setCount(k);
    setExperiment({
      v: next,
      stages: built.stages,
      timeline: built.timeline,
      steps: built.timeline.steps.map((x, i) => {
        const t = built.texts[i];
        if (!t) return { id: x.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, strings.names, strings.and);
        return { id: x.id, baslik: r.baslik, metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur ve hesap adımı baştan oynar; deneyin hazırlık adımındaysak orada kalınır.
    const step = experiment ? player.step : 1;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (CVSS_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(CVSS_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = (label: string, options: readonly string[], value: string | undefined, name: (o: string) => string, choose: (o: string) => void) => (
    <div key={label}>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} className="deney-dugme" onClick={() => choose(o)}>
            {name(o)}
          </button>
        ))}
      </div>
    </div>
  );
  const metricRadios = (metrics: readonly Metric[]) =>
    metrics.map((m) =>
      radios(
        c.metrics[m],
        METRIC_VALUES[m],
        vec[m],
        (o) => (c.values[m] as Readonly<Record<string, string>>)[o] ?? o,
        (o) => start({ ...vec, [m]: o } as Vector),
      ),
    );
  const exampleRadios = radios(
    c.example,
    EXAMPLES.map((e) => e.id),
    exampleOf(vec)?.id,
    (o) => c.examples[o as keyof typeof c.examples],
    (o) => start((EXAMPLES.find((e) => e.id === o) ?? EXAMPLES[0]!).v),
  );

  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {active === 'somurulebilirlik' ? metricRadios(EXPLOIT_METRICS) : active === 'etki' ? metricRadios(IMPACT_METRICS) : exampleRadios}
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

  const summary = (x: Vector, template: string) => {
    const s = score(x);
    return localNumbers(fill(template, { b: s.base.toFixed(1), sev: strings.scene.severities[s.severity], e: oneDecimal(s.exploitability), i: oneDecimal(s.impact) }), lang);
  };

  const card = ((): CardContent | null => {
    if (!active) return null;
    return { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '', extra: summary(vec, c.now) };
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
                  <th scope="col">{c.nameCol}</th>
                  <th scope="col">{c.scoreCol}</th>
                  <th scope="col">{c.vectorCol}</th>
                </tr>
              </thead>
              <tbody>
                {EXAMPLES.map((e) => (
                  <tr key={e.id}>
                    <th scope="row">{e.cve ? `${strings.scene.examples[e.id as keyof typeof strings.scene.examples]}, ${e.cve}` : strings.scene.examples[e.id as keyof typeof strings.scene.examples]}</th>
                    <td>{summary(e.v, c.cell)}</td>
                    <td>
                      <code>{vectorString(e.v)}</code>
                    </td>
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
      className={narrow ? 'oynatici cvss dar' : 'oynatici cvss'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <CvssSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? CVSS_NARROW : CVSS_WIDE} labels={strings.scene} />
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
