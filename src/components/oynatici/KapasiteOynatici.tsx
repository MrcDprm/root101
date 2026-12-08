import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  BAND_HZ,
  bandText,
  BANDS,
  CAP_NARROW,
  CAP_WIDE,
  experiment as buildExperiment,
  frameAt,
  lesson,
  LEVELS,
  maxLevels,
  numText,
  rateText,
  reachable,
  shannon,
  snrRatio,
  SNRS,
  type Band,
  type Levels,
  type Params,
  type Snr,
  type Stage,
} from '@/lib/kapasite.ts';
import { capLabTexts } from '@/i18n/kapasite-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import KapasiteSahnesi, { CAP_PARTS } from '../sahneler/KapasiteSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: seviyeler, grafik ve bilgi kutusu.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Kanal kapasitesi konusunun oynatıcısı. Kişi kanalın bandını, sinyal gürültü oranını ve seviye sayısını seçer; benzetim
// Nyquist hızını, Shannon sınırını ve ulaşılabilen hızı yeniden hesaplar.
export default function KapasiteOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = capLabTexts[lang];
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
    const next: Params = { band: change.band ?? p.band, snr: change.snr ?? p.snr, m: change.m ?? p.m };
    if (experiment && next.band === experiment.p.band && next.snr === experiment.p.snr && next.m === experiment.p.m) return;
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
        return { id: x.id, baslik: localNumbers(r.baslik, lang), metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur. Shannon adımındayken deney Shannon adımından, değilse Nyquist adımından sürer.
    const step = experiment ? player.step : shown.show === 'shannon' ? 1 : 0;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (CAP_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(CAP_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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

  // Her parça ayarları açar: kanal, gürültü ve seviye sayısı.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Band>(c.band, BANDS, p.band, (x) => num(c.bands[x]), (band) => start({ band }))}
      {radios<Snr>(c.snr, SNRS, p.snr, (x) => c.snrs[x], (snr) => start({ snr }))}
      {radios<Levels>(c.levels, LEVELS, p.m, (x) => `${x}`, (m) => start({ m }))}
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
    const b = BAND_HZ[p.band];
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: num(fill(c.now, { b: bandText(b), m: p.m, r: rateText(reachable(b, p.m, p.snr)) })),
    };
  })();

  // Sınırlar: gösterilen kanalın her gürültü düzeyinde Shannon sınırı ve ayırt edilebilen en çok seviye.
  const b = BAND_HZ[p.band];
  const tabs: Tab[] = [
    {
      id: 'sinirlar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.snr}</th>
                  <th scope="col">{c.cols.ratio}</th>
                  <th scope="col">{c.cols.shannon}</th>
                  <th scope="col">{c.cols.levels}</th>
                </tr>
              </thead>
              <tbody>
                {SNRS.filter((x): x is Exclude<Snr, 'yok'> => x !== 'yok').map((x) => (
                  <tr key={x}>
                    <th scope="row" className="mono">{`${x} dB`}</th>
                    <td className="mono">{num(numText(snrRatio(x)))}</td>
                    <td className="mono">{num(rateText(shannon(b, x)))}</td>
                    <td className="mono">{Math.floor(maxLevels(x))}</td>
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
      className={narrow ? 'oynatici kapasite dar' : 'oynatici kapasite'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <KapasiteSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? CAP_NARROW : CAP_WIDE}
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
