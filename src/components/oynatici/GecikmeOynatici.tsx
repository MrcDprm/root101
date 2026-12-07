import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  DELAYS,
  delaysOf,
  DISTANCES,
  experiment as buildExperiment,
  frameAt,
  GECIKME_NARROW,
  GECIKME_WIDE,
  lesson,
  LOADS,
  msText,
  RATES,
  totalOf,
  type Distance,
  type Load,
  type Params,
  type Rate,
  type Stage,
} from '@/lib/gecikme.ts';
import { gecikmeLabTexts } from '@/i18n/gecikme-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import GecikmeSahnesi, { GECIKME_PARTS } from '../sahneler/GecikmeSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: iki yönlendirici, kuyruk, hat, dört gecikme ve yoğunluk grafiği.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Ayar kartı bu parçalardan birine tıklanınca açılır.
const CONTROLLED = new Set(['y1', 'kuyruk', 'hat', 'yogunluk']);
const rateText = (r: number) => (r >= 1000 ? `${r / 1000} Gbit/s` : `${r} Mbit/s`);

// Gecikme türleri konusunun oynatıcısı. Kişi hattın hızını, uzaklığı ve trafik yoğunluğunu değiştirir; benzetim
// paketin yolculuğunu ve dört gecikmeyi yeniden hesaplar.
export default function GecikmeOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = gecikmeLabTexts[lang];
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
  const ms = (x: number) => num(msText(x));

  const start = (change: Partial<Params>) => {
    const next: Params = { rate: change.rate ?? p.rate, km: change.km ?? p.km, load: change.load ?? p.load };
    if (experiment && next.rate === experiment.p.rate && next.km === experiment.p.km && next.load === experiment.p.load) return;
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
    // Oynatma durur ve deney gösterilen aşamanın karşılığından sürer; derste kurulumdan gelen kişi işleme adımına düşer.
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

  const active = selected && (GECIKME_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(GECIKME_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = <T extends number>(label: string, options: readonly T[], value: number, name: (o: T) => string, pick: (o: T) => void) => (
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

  const controls =
    active && CONTROLLED.has(active) ? (
      <div className="deney" role="group" aria-label={ui.labTry}>
        {radios<Rate>(c.rate, RATES, p.rate, rateText, (rate) => start({ rate }))}
        {radios<Distance>(c.km, DISTANCES, p.km, (km) => fill(c.kmUnit, { km }), (km) => start({ km }))}
        {radios<Load>(c.load, LOADS, p.load, (l) => fill(c.loadUnit, { l }), (load) => start({ load }))}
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

  const ds = delaysOf(p);
  const card = ((): CardContent | null => {
    if (!active) return null;
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if (!CONTROLLED.has(active)) return base;
    return {
      ...base,
      extra: fill(c.now, { total: ms(totalOf(p)), proc: ms(ds.isleme), queue: ms(ds.kuyruk), trans: ms(ds.iletim), prop: ms(ds.yayilma) }),
    };
  })();

  // Gecikmeler: dört gecikmenin bu ayarlardaki süresi ve neye bağlı olduğu.
  const tabs: Tab[] = [
    {
      id: 'gecikmeler',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.delay}</th>
                  <th scope="col">{c.cols.value}</th>
                  <th scope="col">{c.cols.depends}</th>
                </tr>
              </thead>
              <tbody>
                {DELAYS.map((d) => (
                  <tr key={d}>
                    <th scope="row">{strings.scene.delays[d]}</th>
                    <td className="mono">{ms(ds[d])}</td>
                    <td>{c.depends[d]}</td>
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
      className={narrow ? 'oynatici gecikme dar' : 'oynatici gecikme'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <GecikmeSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? GECIKME_NARROW : GECIKME_WIDE}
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
