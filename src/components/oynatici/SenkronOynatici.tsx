import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  ASYNC_LIMIT,
  bitsText,
  byteName,
  DATA,
  DATAS,
  DRIFTS,
  experiment as buildExperiment,
  FLAG,
  frameAt,
  lesson,
  percentText,
  receive,
  SENKRON_NARROW,
  SENKRON_WIDE,
  wrongOf,
  type DataKey,
  type Drift,
  type Mode,
  type Params,
  type Show,
  type Stage,
} from '@/lib/senkron.ts';
import { senkronLabTexts } from '@/i18n/senkron-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import SenkronSahnesi, { SENKRON_PARTS } from '../sahneler/SenkronSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: gönderenin saati, hat, alıcının saati, okunan baytlar, kayma göstergesi ve verim.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Tablo ve deney için gösterilen aşamanın yolu: kurulum asenkron çerçeveleri, verim adımı kurtarmalı yolu gösterir.
const modeOf = (s: Show): Mode => (s === 'bos' ? 'asenkron' : s === 'verim' ? 'kurtarma' : s);

// Senkron ve asenkron iletim konusunun oynatıcısı. Kişi alıcının saatinin yavaşlığını ve gönderilen veriyi değiştirir;
// benzetim üç yolun okumalarını, kaymayı ve okunan baytları yeniden hesaplar.
export default function SenkronOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = senkronLabTexts[lang];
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
    const next: Params = { d: change.d ?? p.d, data: change.data ?? p.data };
    if (experiment && next.d === experiment.p.d && next.data === experiment.p.data) return;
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
    // Oynatma durur ve deney gösterilen aşamanın yolundan sürer.
    const same = built.stages.findIndex((s) => s.show === modeOf(shown.show));
    const step = experiment ? player.step : same >= 0 ? same : 0;
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (SENKRON_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(SENKRON_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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

  // Her parça ayarları açar: alıcının saati ve gönderilen veri.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Drift>(c.drift, DRIFTS, p.d, (d) => (d === 0 ? c.same : fill(c.slow, { d })), (d) => start({ d }))}
      {radios<DataKey>(c.data, DATAS, p.data, (x) => c.datas[x], (data) => start({ data }))}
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

  const wrongIn = (m: Mode) => wrongOf(receive(m, p.data, p.d)).length;
  const card = ((): CardContent | null => {
    if (!active) return null;
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: num(fill(c.now, { when: p.d === 0 ? c.whenSame : fill(c.whenSlow, { d: p.d }), wa: wrongIn('asenkron'), ws: wrongIn('senkron'), wk: wrongIn('kurtarma'), lim: percentText(ASYNC_LIMIT) })),
    };
  })();

  // Baytlar: gösterilen yolda her baytın gönderilen ve okunan bitleri, en yüksek bit solda.
  const mode = modeOf(shown.show);
  const r = receive(mode, p.data, p.d);
  const rows = [
    ...(mode === 'asenkron' ? [] : [{ name: c.flag, sent: FLAG, got: r.flag ?? FLAG }]),
    ...DATA[p.data].map((b, k) => ({ name: byteName(b), sent: b, got: r.bytes[k] as number })),
  ];
  const tabs: Tab[] = [
    {
      id: 'baytlar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.byte}</th>
                  <th scope="col">{c.cols.sent}</th>
                  <th scope="col">{c.cols.got}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} aria-current={row.got !== row.sent ? 'true' : undefined}>
                    <th scope="row" className="mono">{row.name}</th>
                    <td className="mono">{bitsText(row.sent)}</td>
                    <td className="mono">{bitsText(row.got)}</td>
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
      className={narrow ? 'oynatici senkron dar' : 'oynatici senkron'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <SenkronSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? SENKRON_NARROW : SENKRON_WIDE}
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
