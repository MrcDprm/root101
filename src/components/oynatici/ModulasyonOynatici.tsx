import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  bitRate,
  bitsPerSymbol,
  bitsText,
  constellation,
  experiment as buildExperiment,
  frameAt,
  lesson,
  MOD_NARROW,
  MOD_WIDE,
  NOISES,
  numText,
  polarOf,
  rateText,
  SCHEMES,
  symbolErrors,
  trials,
  TRIALS,
  type Noise,
  type Params,
  type Scheme,
  type Stage,
} from '@/lib/modulasyon.ts';
import { modLabTexts } from '@/i18n/modulasyon-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import ModulasyonSahnesi, { MOD_PARTS } from '../sahneler/ModulasyonSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: bitler, dalga, yıldız diyagramı ve bilgi kutusu.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Modülasyon konusunun oynatıcısı. Kişi yöntemi ve gürültüyü seçer; benzetim dalgayı, yıldız diyagramını ve alıcının
// kararlarını yeniden hesaplar.
export default function ModulasyonOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = modLabTexts[lang];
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
    const next: Params = { s: change.s ?? p.s, noise: change.noise ?? p.noise };
    if (experiment && next.s === experiment.p.s && next.noise === experiment.p.noise) return;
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
    // Oynatma durur. Gürültü seçilince ya da gürültü adımındayken deney gürültü adımından, değilse dalgadan sürer.
    const toNoise = change.noise !== undefined || shown.show === 'gurultu';
    const step = toNoise ? 1 : experiment ? player.step : 0;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (MOD_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(MOD_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = <T extends string>(label: string, options: readonly T[], value: T, name: (o: T) => string, pick: (o: T) => void) => (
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

  // Her parça ayarları açar: yöntem ve gürültü.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Scheme>(c.scheme, SCHEMES, p.s, (x) => strings.scene.short[x], (s) => start({ s }))}
      {radios<Noise>(c.noise, NOISES, p.noise, (x) => c.noises[x], (noise) => start({ noise }))}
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
    const k = bitsPerSymbol(p.s);
    const name = strings.scene.short[p.s];
    const rate = rateText(bitRate(p.s));
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: num(
        `${k === 1 ? fill(c.nowRateOne, { name, rate }) : fill(c.nowRate, { name, k, rate })} ${fill(c.nowNoise, { noise: strings.scene.noises[p.noise], n: TRIALS, se: symbolErrors(trials(p.s, p.noise)) })}`,
      ),
    };
  })();

  // Semboller: gösterilen yöntemin her sembolünün bitleri, I ve Q bileşeni, genliği ve fazı. FSK fazı değiştirmez, frekansı
  // değiştirir; eksenleri iki frekanstır ve son sütun sembolün frekansını gösterir.
  const fsk = p.s === 'fsk';
  const tabs: Tab[] = [
    {
      id: 'semboller',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.bits}</th>
                  <th scope="col">{fsk ? 'f0' : c.cols.i}</th>
                  <th scope="col">{fsk ? 'f1' : c.cols.q}</th>
                  <th scope="col">{c.cols.amp}</th>
                  <th scope="col">{fsk ? c.cols.freq : c.cols.phase}</th>
                </tr>
              </thead>
              <tbody>
                {constellation(p.s).map((x) => {
                  const polar = polarOf(p.s, x.bits);
                  return (
                    <tr key={bitsText(x.bits)}>
                      <th scope="row" className="mono">{bitsText(x.bits)}</th>
                      <td className="mono">{num(numText(x.p.i))}</td>
                      <td className="mono">{num(numText(x.p.q))}</td>
                      <td className="mono">{num(numText(polar.amp))}</td>
                      <td className="mono">{fsk ? `f${x.bits[0]}` : polar.amp === 0 ? '-' : `${num(numText(polar.deg))}°`}</td>
                    </tr>
                  );
                })}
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
      className={narrow ? 'oynatici modulasyon dar' : 'oynatici modulasyon'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <ModulasyonSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? MOD_NARROW : MOD_WIDE}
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
