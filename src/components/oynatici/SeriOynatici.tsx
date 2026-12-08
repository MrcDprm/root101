import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  CLOCKS,
  experiment as buildExperiment,
  frameAt,
  bitRateText,
  freqText,
  lengthText,
  LENGTHS,
  lesson,
  maxParallelHz,
  offsetNs,
  parallelNs,
  SERI_NARROW,
  SERI_WIDE,
  serialNs,
  shiftOf,
  timeText,
  WIRES,
  type Length,
  type Params,
  type Stage,
} from '@/lib/seri.ts';
import { seriLabTexts } from '@/i18n/seri-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import SeriSahnesi, { SERI_PARTS } from '../sahneler/SeriSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: gönderen, kablo, saat teli, zamanlama, okunan baytlar ve karşılaştırma.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Seri ve paralel iletim konusunun oynatıcısı. Kişi saat hızını ve kablo uzunluğunu değiştirir; benzetim paralel yolun
// kaymasını, okunan baytları ve iki yolun süresini yeniden hesaplar.
export default function SeriOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = seriLabTexts[lang];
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
  // Dersin hızlı seri adımı 8 Gbit/s, yani 8 GHz'lik tiktedir; deneyin saat seçeneklerinde yoktur, oradan başlayan deney
  // 1 GHz'le açılır ve kart bunu söyler. Kart ve tablo gösterilen saati kullanır: 8 GHz'te paralel bir kablonun tellerinin
  // kaç tik kaydığı da görünür.
  const startClock = (CLOCKS as readonly number[]).includes(p.f) ? p.f : 1e9;

  const start = (change: Partial<Params>) => {
    const next: Params = { f: change.f ?? startClock, L: change.L ?? p.L };
    if (experiment && next.f === experiment.p.f && next.L === experiment.p.L) return;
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
    // Oynatma durur ve deney gösterilen aşamanın karşılığından sürer; kayma adımı paralel, hızlı adım seri adıma düşer.
    const show = shown.show === 'bos' ? 'paralel' : shown.show;
    const same = built.stages.findIndex((s) => s.show === show);
    const step = experiment ? player.step : same >= 0 ? same : 0;
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (SERI_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(SERI_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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

  // Her parça ayarları açar: saat hızı ve kablo uzunluğu.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<number>(c.clock, CLOCKS, p.f, (f) => num(freqText(f)), (f) => start({ f }))}
      {radios<Length>(c.length, LENGTHS, p.L, (L) => num(lengthText(L)), (L) => start({ L }))}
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
      extra: num(fill(c.now, { f: freqText(p.f), tp: timeText(parallelNs(p.f)), ts: timeText(serialNs(p.f)), L: lengthText(p.L), fmax: freqText(maxParallelHz(p.L)) })) + (startClock === p.f ? '' : ` ${num(fill(c.fastNote, { r: bitRateText(p.f) }))}`),
    };
  })();

  // Teller: her veri telinin saat teline göre farkı ve gösterilen saatte alıcının o telden hangi tiki okuduğu.
  const offsetName = (ns: number) => (ns > 0 ? fill(c.offsets.behind, { t: num(timeText(ns)) }) : ns < 0 ? fill(c.offsets.ahead, { t: num(timeText(-ns)) }) : c.offsets.none);
  const tickName = (s: number) => (s === 0 ? c.ticks.same : s === -1 ? c.ticks.prev1 : s < -1 ? fill(c.ticks.prevN, { n: -s }) : s === 1 ? c.ticks.next1 : fill(c.ticks.nextN, { n: s }));
  const tabs: Tab[] = [
    {
      id: 'teller',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.wire}</th>
                  <th scope="col">{c.cols.offset}</th>
                  <th scope="col">{c.cols.read}</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: WIRES }, (_, i) => {
                  const s = shiftOf(i, p.f, p.L);
                  return (
                    <tr key={i} aria-current={s !== 0 ? 'true' : undefined}>
                      <th scope="row" className="mono">{`D${i}`}</th>
                      <td className="mono">{offsetName(offsetNs(i, p.L))}</td>
                      <td>{tickName(s)}</td>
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
      className={narrow ? 'oynatici seri dar' : 'oynatici seri'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <SeriSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? SERI_NARROW : SERI_WIDE}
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
