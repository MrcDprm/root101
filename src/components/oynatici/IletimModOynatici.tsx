import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  delivered,
  experiment as buildExperiment,
  frameAt,
  IMOD_NARROW,
  IMOD_WIDE,
  lesson,
  LOAD,
  LOADS,
  MODES,
  numText,
  plan,
  stagePlan,
  TURNS,
  type Load,
  type Mode,
  type Params,
  type Stage,
  type Turn,
} from '@/lib/iletimmod.ts';
import { imodLabTexts } from '@/i18n/iletimmod-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import IletimModSahnesi, { IMOD_PARTS } from '../sahneler/IletimModSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: iki cihaz, hat ve zaman çizelgesi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// İletim modları konusunun oynatıcısı. Kişi modu, yükü ve yön değiştirme süresini seçer; benzetim iki yönün
// çerçevelerini yeniden planlar.
export default function IletimModOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = imodLabTexts[lang];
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
    const next: Params = { mode: change.mode ?? p.mode, load: change.load ?? p.load, turn: change.turn ?? p.turn };
    if (experiment && next.mode === experiment.p.mode && next.load === experiment.p.load && next.turn === experiment.p.turn) return;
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
    // Oynatma durur. Karşılaştırma adımındayken deney karşılaştırmadan, değilse gönderimden sürer.
    const step = experiment ? player.step : shown.show === 'karsilastir' ? 1 : 0;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (IMOD_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(IMOD_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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

  // Her parça ayarları açar: mod, yük ve geçiş süresi.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Mode>(c.mode, MODES, p.mode, (x) => strings.scene.short[x], (mode) => start({ mode }))}
      {radios<Load>(c.load, LOADS, p.load, (x) => c.loads[x], (load) => start({ load }))}
      {radios<Turn>(c.turn, TURNS, p.turn, (x) => num(fill(c.turnText, { t: x })), (turn) => start({ turn }))}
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
    const pl = plan(p.mode, p.load, p.turn);
    const { a, b } = LOAD[p.load];
    const n = delivered(pl, 'a').n + delivered(pl, 'b').n;
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: num(fill(c.now, { mode: strings.scene.short[p.mode], n, total: a + b, t: numText(pl.finish) })),
    };
  })();

  // Çerçeveler: gösterilen planın her çerçevesi, ne zaman başladığı ve vardığı.
  const rows = (experiment ? stagePlan({ id: '', show: 'gonder', p }) : stagePlan(shown)).sends;
  const tabs: Tab[] = [
    {
      id: 'cerceveler',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.from}</th>
                  <th scope="col">{c.cols.n}</th>
                  <th scope="col">{c.cols.start}</th>
                  <th scope="col">{c.cols.end}</th>
                  <th scope="col">{c.cols.state}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={`${s.from}${s.n}`}>
                    <th scope="row">{s.from === 'a' ? strings.scene.stationA : strings.scene.stationB}</th>
                    <td className="mono">{`${s.from.toUpperCase()}${s.n + 1}`}</td>
                    <td className="mono">{num(fill(strings.scene.ms, { t: numText(s.start) }))}</td>
                    <td className="mono">{num(fill(strings.scene.ms, { t: numText(s.end) }))}</td>
                    <td>{s.ok ? c.ok : c.bad}</td>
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
      className={narrow ? 'oynatici iletimmod dar' : 'oynatici iletimmod'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <IletimModSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? IMOD_NARROW : IMOD_WIDE}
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
