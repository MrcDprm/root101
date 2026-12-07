import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  ACTIVITY,
  ANAHTARLAMA_NARROW,
  ANAHTARLAMA_WIDE,
  CHANNELS,
  circuitTime,
  experiment as buildExperiment,
  frameAt,
  lesson,
  overflowOf,
  PACKETS,
  packetTime,
  percentText,
  secondsText,
  TINY,
  USERS,
  type Activity,
  type Packets,
  type Params,
  type Stage,
  type Users,
} from '@/lib/anahtarlama.ts';
import { anahtarlamaLabTexts } from '@/i18n/anahtarlama-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import AnahtarlamaSahnesi, { ANAHTARLAMA_PARTS } from '../sahneler/AnahtarlamaSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: gönderen, alıcı, yönlendiriciler, hatlar, süre çubukları ve dağılım grafiği.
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
const CONTROLLED = new Set(['kaynak', 'yonlendiriciler', 'hatlar', 'dagilim']);

// Paket ve devre anahtarlama konusunun oynatıcısı. Kişi paket sayısını, kullanıcı sayısını ve kullanıcıların etkin olma
// oranını değiştirir; benzetim iki yolun gönderimini ve etkin kullanıcıların dağılımını yeniden üretir.
export default function AnahtarlamaOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = anahtarlamaLabTexts[lang];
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
    const next: Params = { packets: change.packets ?? p.packets, users: change.users ?? p.users, active: change.active ?? p.active };
    if (experiment && next.packets === experiment.p.packets && next.users === experiment.p.users && next.active === experiment.p.active) return;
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
        return { id: s.id, baslik: localNumbers(r.baslik, lang), metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur ve deney gösterilen aşamanın karşılığından sürer; derste kurulum ya da başlangıçtan gelen kişi devre
    // adımına, özetten gelen dağılıma düşer.
    const same = built.stages.findIndex((s) => s.id === shown.id);
    const step = experiment ? player.step : same >= 0 ? same : shown.show === 'ozet' ? built.stages.length - 1 : 0;
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (ANAHTARLAMA_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(ANAHTARLAMA_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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
        {radios<Packets>(c.packets, PACKETS, p.packets, (n) => String(n), (packets) => start({ packets }))}
        {radios<Users>(c.users, USERS, p.users, (n) => String(n), (users) => start({ users }))}
        {radios<Activity>(c.active, ACTIVITY, p.active, (a) => fill(c.activeUnit, { a }), (a) => start({ active: a }))}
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
    return { ...base, extra: num(fill(c.now, { devre: secondsText(circuitTime()), paket: secondsText(packetTime(p.packets)) })) };
  })();

  const overText = (users: number) => {
    if (users <= CHANNELS) return c.none;
    const o = overflowOf(users, p.active);
    return o < TINY ? c.tiny : num(fill(c.activeUnit, { a: percentText(o) }));
  };

  const table = (heading: string, head: readonly string[], rows: readonly { key: number; current: boolean; cells: readonly string[] }[]) => (
    <div className="panel tablo-paneli">
      <h3>{heading}</h3>
      <div className="kaydirma">
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} aria-current={r.current ? 'true' : undefined}>
                <th scope="row" className="mono">
                  {r.key}
                </th>
                {r.cells.map((x, i) => (
                  <td key={i} className="mono">
                    {x}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  // Süreler: dört paket sayısında iki yol. Kullanıcılar: aynı etkin olma oranında dört kullanıcı sayısı.
  const tabs: Tab[] = [
    {
      id: 'sureler',
      label: c.times,
      node: table(
        c.times,
        [c.timeCols.packets, c.timeCols.devre, c.timeCols.paket],
        PACKETS.map((n) => ({ key: n, current: n === p.packets, cells: [num(secondsText(circuitTime())), num(secondsText(packetTime(n)))] })),
      ),
    },
    {
      id: 'kullanicilar',
      label: c.usersTable,
      node: table(
        c.usersTable,
        [c.userCols.users, c.userCols.devre, c.userCols.over],
        USERS.map((n) => ({ key: n, current: n === p.users, cells: [String(Math.min(n, CHANNELS)), overText(n)] })),
      ),
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici anahtarlama dar' : 'oynatici anahtarlama'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <AnahtarlamaSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? ANAHTARLAMA_NARROW : ANAHTARLAMA_WIDE}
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
