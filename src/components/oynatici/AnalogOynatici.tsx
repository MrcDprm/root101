import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  ANALOG_DEFAULT,
  ANALOG_NARROW,
  ANALOG_WIDE,
  BITS,
  experiment as buildExperiment,
  frameAt,
  lesson,
  levelCount,
  measureRows,
  NOISE_AMP,
  NOISES,
  RATES,
  sameParams,
  type AnalogParams,
  type AnalogRun,
} from '@/lib/analog.ts';
import { analogLabTexts } from '@/i18n/analog-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import AnalogSahnesi, { ANALOG_PARTS } from '../sahneler/AnalogSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: iki yolun cihazları ve hatları.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: AnalogParams;
  readonly run: AnalogRun;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Analog ve sayısal konusunun oynatıcısı. Kişi ADC'den bit sayısını ve örnekleme hızını, hatlardan gürültüyü değiştirir;
// benzetim iki yolu, ölçümleri ve metinleri yeniden üretir.
export default function AnalogOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = analogLabTexts[lang];
  const c = strings.controls;
  const [lessonRun] = useState(() => lesson().run);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? ANALOG_DEFAULT;
  const run = experiment?.run ?? lessonRun;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const f = frameAt(run, now);

  const start = (next: AnalogParams) => {
    // Zaten seçili olan ayar deneyi yeniden kurmaz, oynatma da durmaz.
    if (sameParams(next, params)) return;
    const n = count + 1;
    const built = buildExperiment(next, `deney${n}-`);
    setCount(n);
    setExperiment({
      params: next,
      run: built.run,
      timeline: built.timeline,
      steps: built.timeline.steps.map((s, i) => {
        const t = built.texts[i];
        if (!t) return { id: s.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, {}, strings.and);
        return { id: s.id, baslik: r.baslik, metin: localNumbers(r.metin, lang) };
      }),
    });
    // Kişi ayarları art arda değiştirebilsin diye oynatma durur; adımı korunur.
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(player.step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (ANALOG_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(ANALOG_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const group = (label: string, options: readonly { key: string; text: string; on: boolean; run: () => void }[]) => (
    <>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.on} className="deney-dugme" onClick={o.run}>
            {o.text}
          </button>
        ))}
      </div>
    </>
  );
  const controls = (() => {
    if (active === 'adc')
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.bits,
            BITS.map((b) => ({ key: String(b), text: String(b), on: params.bits === b, run: () => start({ ...params, bits: b }) })),
          )}
          {group(
            c.rate,
            RATES.map((r) => ({ key: String(r), text: fill(c.rateValue, { khz: r }), on: params.rate === r, run: () => start({ ...params, rate: r }) })),
          )}
        </div>
      );
    if (active === 'hat-analog' || active === 'hat-sayisal')
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.noise,
            NOISES.map((x) => ({ key: x, text: c.noiseNames[x], on: params.noise === x, run: () => start({ ...params, noise: x }) })),
          )}
        </div>
      );
    return undefined;
  })();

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
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    const { bits, rate, noise } = run.params;
    if (active === 'adc' || active === 'dac') return { ...base, extra: fill(c.adcNow, { khz: rate, bits, levels: levelCount(bits), kbps: rate * bits }) };
    if (active === 'hat-analog' || active === 'hat-sayisal') return { ...base, extra: fill(c.lineNow, { mv: Math.round(NOISE_AMP[noise] * 1000) }) };
    return base;
  })();

  // Gerçek görünüm: ADC'nin aldığı örnekler ve iki yolun sonundaki değerler, örnek örnek.
  const rows = measureRows(run, f);
  const cell = (x: number | string | null) => (x === null ? '' : String(x));
  const micro = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const tabs: Tab[] = [
    {
      id: 'olcum',
      label: c.measure,
      empty: rows.length === 0,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.measure}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  {(['i', 'us', 'mv', 'level', 'code', 'digital', 'analog'] as const).map((k) => (
                    <th key={k} scope="col">
                      {c.cols[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7}>{c.empty}</td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.i}>
                      <td>{r.i}</td>
                      <td className="mono">{micro.format(r.us)}</td>
                      <td className="mono">{r.mv}</td>
                      <td className="mono">{cell(r.level)}</td>
                      <td className="mono">{cell(r.code)}</td>
                      <td className="mono">{cell(r.digital)}</td>
                      <td className="mono">{cell(r.analog)}</td>
                    </tr>
                  ))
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
      className={narrow ? 'oynatici analog dar' : 'oynatici analog'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <AnalogSahnesi run={run} now={now} selection={selection} title={sceneTitle} layout={narrow ? ANALOG_NARROW : ANALOG_WIDE} labels={strings.scene} />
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
      // Her deney yeni bir anahtar verir; telefonda adım sayısı değişse de ayarların kartı açık kalır.
      selectKey={count}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
