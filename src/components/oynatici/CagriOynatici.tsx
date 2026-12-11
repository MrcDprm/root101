import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  CAGRI_NARROW,
  CAGRI_WIDE,
  CALLS,
  experiment as buildExperiment,
  frameAt,
  lesson,
  NUMBER,
  outcome,
  SYSCALL_OF,
  USERS,
  type Call,
  type Params,
  type Stage,
  type User,
} from '@/lib/cagri.ts';
import { cagriLabTexts } from '@/i18n/cagri-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import CagriSahnesi, { CAGRI_PARTS } from '../sahneler/CagriSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: program, yazmaçlar, tanıtıcılar, tablo ve çekirdek işlevi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Programın gördüğü sonuç, tablo ve kart için: hatada errno, yoksa dönen değer.
const resultOf = (call: Call, user: User) => {
  const o = outcome({ call, user });
  return o.errno ? `-1, ${o.errno}` : String(o.ret);
};

// Sistem çağrıları konusunun oynatıcısı. Kişi çağrıyı ve programı çalıştıran kullanıcıyı seçer; benzetim çağrıyı
// yeniden oynatır.
export default function CagriOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = cagriLabTexts[lang];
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

  const start = (next: Params) => {
    if (experiment && next.call === p.call && next.user === p.user) return;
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
        return { id: x.id, baslik: r.baslik, metin: r.metin };
      }),
    });
    // Oynatma durur ve çağrı adımı baştan oynar; deneyin hazırlık adımındaysak orada kalınır.
    const step = experiment ? player.step : 1;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (CAGRI_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(CAGRI_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const radios = <T extends string>(label: string, options: readonly T[], value: T, name: (o: T) => string, choose: (o: T) => void) => (
    <>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} className="deney-dugme" onClick={() => choose(o)}>
            {name(o)}
          </button>
        ))}
      </div>
    </>
  );

  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {radios<Call>(c.call, CALLS, p.call, (x) => c.calls[x], (call) => start({ ...p, call }))}
      {radios<User>(c.user, USERS, p.user, (x) => c.users[x], (user) => start({ ...p, user }))}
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
      extra: fill(c.now, { s: SYSCALL_OF[p.call], n: NUMBER[SYSCALL_OF[p.call]], r: resultOf(p.call, p.user) }),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'cagrilar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.callCol}</th>
                  <th scope="col">{c.syscallCol}</th>
                  <th scope="col">{c.normalCol}</th>
                  <th scope="col">{c.rootCol}</th>
                </tr>
              </thead>
              <tbody>
                {CALLS.map((call) => (
                  <tr key={call}>
                    <th scope="row">{c.calls[call]}</th>
                    <td>{`${SYSCALL_OF[call]}, ${NUMBER[SYSCALL_OF[call]]}`}</td>
                    <td>{resultOf(call, 'normal')}</td>
                    <td>{resultOf(call, 'root')}</td>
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
      className={narrow ? 'oynatici cagri dar' : 'oynatici cagri'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <CagriSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? CAGRI_NARROW : CAGRI_WIDE} labels={strings.scene} />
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
