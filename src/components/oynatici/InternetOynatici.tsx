import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  CUTS,
  DEVICE_OF,
  experiment as buildExperiment,
  frameAt,
  INTERNET_NARROW,
  INTERNET_WIDE,
  lesson,
  MODES,
  routeOf,
  TARGETS,
  type Cut,
  type Mode,
  type Params,
  type Route,
  type Stage,
  type Target,
} from '@/lib/internet.ts';
import { internetLabTexts } from '@/i18n/internet-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import InternetSahnesi, { INTERNET_PARTS } from '../sahneler/InternetSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: ağların kademeleri, içerik ağı, IXP, cihazlar ve iki yol satırı.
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
const CONTROLLED = new Set(['kademe1', 'bolgesel', 'erisim', 'icerik', 'ixp', 'uclar']);

// İnternet mimarisi konusunun oynatıcısı. Kişi hedefi, ağların yapısını ve kopan bağlantıyı seçer; benzetim paketin
// yolunu ağların ilişkilerine göre yeniden bulur.
export default function InternetOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = internetLabTexts[lang];
  const c = strings.controls;
  const names: Readonly<Record<string, string>> = strings.names;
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

  const start = (change: Partial<Params>) => {
    const next: Params = { target: change.target ?? p.target, mode: change.mode ?? p.mode, cut: change.cut ?? p.cut };
    if (experiment && next.target === experiment.p.target && next.mode === experiment.p.mode && next.cut === experiment.p.cut) return;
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
        const r = renderText(t, strings.steps, names, strings.and);
        return { id: s.id, baslik: r.baslik, metin: r.metin };
      }),
    });
    // Oynatma durur; derste karşılaştırma adımındaki kişi deneyin karşılaştırma adımına, öteki adımlardaki yol adımına düşer.
    const same = built.stages.findIndex((s) => s.show === shown.show);
    const step = experiment ? player.step : same >= 0 ? same : 0;
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (INTERNET_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(INTERNET_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = <T extends string>(label: string, options: readonly T[], value: string, name: (o: T) => string, pick: (o: T) => void) => (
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

  const deviceName = (t: Target) => names[DEVICE_OF[t] as string] ?? t;
  const controls =
    active && CONTROLLED.has(active) ? (
      <div className="deney" role="group" aria-label={ui.labTry}>
        {radios<Target>(c.target, TARGETS, p.target, deviceName, (target) => start({ target }))}
        {radios<Mode>(c.mode, MODES, p.mode, (m) => strings.scene.modes[m], (mode) => start({ mode }))}
        {radios<Cut>(c.cut, CUTS, p.cut, (x) => (x === 'yok' ? c.none : (names[x] ?? x)), (cut) => start({ cut }))}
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

  const route = routeOf(p.target, p.mode, p.cut) as Route;
  const card = ((): CardContent | null => {
    if (!active) return null;
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if (!CONTROLLED.has(active)) return base;
    return { ...base, extra: fill(c.now, { n: route.hops.length, paid: route.paid, peer: route.peer }) };
  })();

  // Yollar: bu yapıda ve bu kopuklukta üç hedefin yolu.
  const tabs: Tab[] = [
    {
      id: 'yollar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  {[c.cols.target, c.cols.links, c.cols.paid, c.cols.peer].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {TARGETS.map((t) => {
                  const r = routeOf(t, p.mode, p.cut) as Route;
                  return (
                    <tr key={t} aria-current={t === p.target ? 'true' : undefined}>
                      <th scope="row">{deviceName(t)}</th>
                      <td className="mono">{r.hops.length}</td>
                      <td className="mono">{r.paid}</td>
                      <td className="mono">{r.peer}</td>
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
      className={narrow ? 'oynatici internet dar' : 'oynatici internet'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <InternetSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? INTERNET_NARROW : INTERNET_WIDE}
            labels={{ ...strings.scene, names }}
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
