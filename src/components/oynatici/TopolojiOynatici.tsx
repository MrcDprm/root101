import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  cablesOf,
  deliver,
  experiment as buildExperiment,
  faultsFor,
  frameAt,
  lesson,
  portsOf,
  reachOf,
  SIZES,
  targetsOf,
  TOPO_NARROW,
  TOPO_WIDE,
  TOPOS,
  type Fault,
  type Net,
  type Size,
  type Stage,
  type Topo,
} from '@/lib/topoloji.ts';
import { topoLabTexts } from '@/i18n/topoloji-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import TopolojiSahnesi, { TOPO_PARTS } from '../sahneler/TopolojiSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: bilgisayarlar, anahtar, kablolar ve beş bağlantı biçimi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly net: Net;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Ayar kartı bu parçalardan birine tıklanınca açılır.
const CONTROLLED = new Set(['kaynak', 'hedef', 'kablolar', ...TOPOS.map((t) => `topo-${t}`)]);

// Topolojiler konusunun oynatıcısı. Kişi bağlantı biçimini, bilgisayar sayısını, hedefi ve arızayı değiştirir; benzetim
// kurulumu, mesajı, varsa arızayı ve sonucu adım adım yeniden üretir. Deney gösterilen adımın ağından başlar.
export default function TopolojiOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = topoLabTexts[lang];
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
  const now = clockOf(frame);
  const shown = frameAt(stages, now).stage;
  // Ayarlar gösterilen adımın ağından başlar; deney açıksa deneyin ağından.
  const net = experiment?.net ?? shown.net;

  const start = (change: Partial<Net>) => {
    const topo = change.topo ?? net.topo;
    const n = change.n ?? net.n;
    const fault: Fault = faultsFor(topo).includes(change.fault ?? net.fault) ? (change.fault ?? net.fault) : 'yok';
    const targets = targetsOf(n);
    const want = change.target ?? net.target;
    const target = targets.includes(want) ? want : (targets[targets.length - 1] as string);
    const next: Net = { topo, n, target, fault };
    if (experiment && JSON.stringify(next) === JSON.stringify(experiment.net)) return;
    const k = count + 1;
    const built = buildExperiment(next, `deney${k}-`);
    setCount(k);
    setExperiment({
      net: next,
      stages: built.stages,
      timeline: built.timeline,
      steps: built.timeline.steps.map((s, i) => {
        const t = built.texts[i];
        if (!t) return { id: s.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, strings.names, strings.and);
        return { id: s.id, baslik: r.baslik, metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur, adım yerinde kalır; böylece değişikliğin sonucu hemen görünür ve telefonda ayar kartı kapanmaz.
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(player.step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (TOPO_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(TOPO_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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
          <button key={String(o)} type="button" role="radio" aria-checked={value === o} className="deney-dugme" onClick={() => pick(o)}>
            {name(o)}
          </button>
        ))}
      </div>
    </>
  );

  const controls =
    active && CONTROLLED.has(active) ? (
      <div className="deney" role="group" aria-label={ui.labTry}>
        {radios<Topo>(c.topo, TOPOS, net.topo, (t) => strings.scene.topos[t], (topo) => start({ topo }))}
        {radios<Size>(c.size, SIZES, net.n, (s) => String(s), (n) => start({ n }))}
        {radios<string>(c.target, targetsOf(net.n), net.target, (t) => t, (target) => start({ target }))}
        {radios<Fault>(c.fault, faultsFor(net.topo), net.fault, (x) => c.faults[x], (fault) => start({ fault }))}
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
    return { ...base, extra: fill(c.now, { cables: cablesOf(net.topo, net.n), ports: portsOf(net.topo, net.n), m: net.n - 1, reach: reachOf(net).length }) };
  })();

  // Karşılaştırma tablosu: aynı bilgisayar sayısında beş biçim.
  const tabs: Tab[] = [
    {
      id: 'karsilastirma',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  {(['topo', 'cables', 'ports', 'hops', 'cut'] as const).map((k) => (
                    <th key={k} scope="col">
                      {fill(c.cols[k], { target: net.target })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {TOPOS.map((topo) => {
                  const d = deliver({ ...net, topo, fault: 'yok' });
                  return (
                    <tr key={topo} aria-current={topo === net.topo ? 'true' : undefined}>
                      <th scope="row">{strings.scene.topos[topo]}</th>
                      <td className="mono">{cablesOf(topo, net.n)}</td>
                      <td className="mono">{portsOf(topo, net.n)}</td>
                      <td className="mono">{d.ok ? d.hops : c.none}</td>
                      <td>{c.cut[topo]}</td>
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
      className={narrow ? 'oynatici topoloji dar' : 'oynatici topoloji'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <TopolojiSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? TOPO_NARROW : TOPO_WIDE} labels={strings.scene} />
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
