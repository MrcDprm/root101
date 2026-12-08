import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  dbText,
  DISTANCES,
  distText,
  experiment as buildExperiment,
  frameAt,
  lesson,
  limitOf,
  lossOf,
  MEDIA,
  NOISES,
  ORTAM_NARROW,
  ORTAM_WIDE,
  type Distance,
  type Noise,
  type Params,
  type Stage,
} from '@/lib/ortam.ts';
import { ortamLabTexts } from '@/i18n/ortam-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import OrtamSahnesi, { ORTAM_PARTS } from '../sahneler/OrtamSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: dört ortam, motor, fırın ve zayıflama grafiği.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// İletim ortamları konusunun oynatıcısı. Kişi uzaklığı ve parazit kaynağını değiştirir; benzetim dört ortamın kaybını,
// gereken tekrarlayıcıları ve parazitin etkisini yeniden hesaplar. Her parça ayar kartını açar.
export default function OrtamOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = ortamLabTexts[lang];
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
  const num = (x: string) => localNumbers(x, lang);

  const start = (change: Partial<Params>) => {
    const next: Params = { d: change.d ?? p.d, noise: change.noise ?? p.noise };
    if (experiment && next.d === experiment.p.d && next.noise === experiment.p.noise) return;
    const k = count + 1;
    const built = buildExperiment(next, `deney${k}-`);
    setCount(k);
    setExperiment({
      p: next,
      stages: built.stages,
      timeline: built.timeline,
      steps: built.timeline.steps.map((s, i) => {
        const t = built.texts[i];
        if (!t) return { id: s.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, strings.names, strings.and);
        return { id: s.id, baslik: localNumbers(r.baslik, lang), metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur ve deney gösterilen aşamanın karşılığından sürer; derste kurulumdan gelen kişi ilk ortama düşer.
    const same = built.stages.findIndex((s) => s.id === shown.id);
    const step = experiment ? player.step : same >= 0 ? same : 0;
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (ORTAM_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(ORTAM_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = <T extends string | number>(label: string, options: readonly T[], value: T, name: (o: T) => string, pick: (o: T) => void) => (
    <>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} className="deney-dugme" onClick={() => pick(o)}>
            {name(o)}
          </button>
        ))}
      </div>
    </>
  );

  // Her parça ayarları açar: uzaklık bütün ortamları, parazit kaynağı motorla fırını değiştirir.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Distance>(c.dist, DISTANCES, p.d, (d) => num(distText(d)), (d) => start({ d }))}
      {radios<Noise>(c.noise, NOISES, p.noise, (n) => c.noises[n], (noise) => start({ noise }))}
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

  const loss = (m: (typeof MEDIA)[number]) => num(dbText(lossOf(m, p.d)));
  const card = ((): CardContent | null => {
    if (!active) return null;
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: fill(c.now, { dist: num(distText(p.d)), utp: loss('utp'), koaks: loss('koaks'), fiber: loss('fiber'), kablosuz: loss('kablosuz') }),
    };
  })();

  // Ortamlar: her ortamın sinyali neyle taşıdığı, bu uzaklıktaki kaybı, sınırı ve parazite karşı durumu.
  const tabs: Tab[] = [
    {
      id: 'ortamlar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.medium}</th>
                  <th scope="col">{c.cols.carrier}</th>
                  <th scope="col">{c.cols.loss}</th>
                  <th scope="col">{c.cols.limit}</th>
                  <th scope="col">{c.cols.noise}</th>
                </tr>
              </thead>
              <tbody>
                {MEDIA.map((m) => (
                  <tr key={m}>
                    <th scope="row">{strings.scene.short[m]}</th>
                    <td>{c.carriers[m]}</td>
                    <td className="mono">{loss(m)}</td>
                    <td className="mono">{num(distText(limitOf(m)))}</td>
                    <td>{c.guards[m]}</td>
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
      className={narrow ? 'oynatici ortam dar' : 'oynatici ortam'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <OrtamSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? ORTAM_NARROW : ORTAM_WIDE}
            labels={strings.scene}
            decimal={lang === 'tr' ? ',' : '.'}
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
