import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  COUNTS,
  DAGITIM_NARROW,
  DAGITIM_WIDE,
  experiment as buildExperiment,
  frameAt,
  lesson,
  LESSON_PARAMS,
  PEER_UPS,
  secondsText,
  timeOf,
  type Count,
  type Params,
  type PeerUp,
  type Stage,
} from '@/lib/dagitim.ts';
import { dagitimLabTexts } from '@/i18n/dagitim-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import DagitimSahnesi, { DAGITIM_PARTS } from '../sahneler/DagitimSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: sunucu, alıcılar, iki yolun süre çubukları ve grafik.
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
const CONTROLLED = new Set(['sunucu', 'alicilar', 'grafik']);

// İstemci sunucu ve eşler arası konusunun oynatıcısı. Kişi alıcı sayısını ve bir eşin yükleme hızını değiştirir; benzetim
// iki yolun dağıtımını ve süre grafiğini yeniden üretir. Deney gösterilen adımın ayarlarından başlar.
export default function DagitimOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = dagitimLabTexts[lang];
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
  // Dersin ilk adımlarında tek alıcı var; ayarlar o durumda dersin alıcı sayısından başlar.
  const p: Params = experiment?.p ?? ((COUNTS as readonly number[]).includes(shown.p.n) ? shown.p : { ...shown.p, n: LESSON_PARAMS.n });

  const start = (change: Partial<Params>) => {
    const next: Params = { n: change.n ?? p.n, u: change.u ?? p.u };
    if (experiment && next.n === experiment.p.n && next.u === experiment.p.u) return;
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
        const r = renderText(t, strings.steps, {}, strings.and);
        return { id: s.id, baslik: r.baslik, metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur ve deney gösterilen aşamanın karşılığından sürer: istemci sunucu adımından gelen kişi deneyin istemci
    // sunucu adımında kalır, grafik ya da özetten gelen grafikte. Böylece değişikliğin sonucu hemen görünür.
    const same = built.stages.findIndex((s) => s.id === shown.id);
    const step = experiment ? player.step : same >= 0 ? same : shown.show === 'grafik' || shown.show === 'ozet' ? built.stages.length - 1 : 0;
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (DAGITIM_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(DAGITIM_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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
        {radios<Count>(c.n, COUNTS, p.n, (n) => String(n), (n) => start({ n }))}
        {radios<PeerUp>(c.u, PEER_UPS, p.u, (u) => fill(c.unit, { u }), (u) => start({ u }))}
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
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if (!CONTROLLED.has(active)) return base;
    return { ...base, extra: fill(c.now, { cs: secondsText(timeOf('cs', p)), p2p: secondsText(timeOf('p2p', p)) }) };
  })();

  // Süreler tablosu: aynı yükleme hızında dört alıcı sayısı.
  const tabs: Tab[] = [
    {
      id: 'sureler',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  {(['n', 'cs', 'p2p'] as const).map((k) => (
                    <th key={k} scope="col">
                      {c.cols[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COUNTS.map((n) => (
                  <tr key={n} aria-current={n === p.n ? 'true' : undefined}>
                    <th scope="row" className="mono">
                      {n}
                    </th>
                    <td className="mono">{secondsText(timeOf('cs', { n, u: p.u }))}</td>
                    <td className="mono">{secondsText(timeOf('p2p', { n, u: p.u }))}</td>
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
      className={narrow ? 'oynatici dagitim dar' : 'oynatici dagitim'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <DagitimSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? DAGITIM_NARROW : DAGITIM_WIDE}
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
