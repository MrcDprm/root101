import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  ACTIONS,
  allowed,
  experiment as buildExperiment,
  frameAt,
  KIMLIK_NARROW,
  KIMLIK_WIDE,
  lesson,
  outcome,
  PEOPLE,
  ROLES,
  type Action,
  type Params,
  type Person,
  type Role,
  type Stage,
} from '@/lib/kimlik.ts';
import { kimlikLabTexts } from '@/i18n/kimlik-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import KimlikSahnesi, { KIMLIK_PARTS } from '../sahneler/KimlikSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: kişi, giriş sunucusu, oturum çerezi ve uygulama.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Kimlik doğrulama ve yetkilendirme konusunun oynatıcısı. Kişi hesaba kimin girdiğini, ikinci adımı, hesabın rolünü
// ve istenen işlemi seçer; benzetim girişi ve isteği yeniden oynatır.
export default function KimlikOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = kimlikLabTexts[lang];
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
    if (experiment && next.who === p.who && next.mfa === p.mfa && next.role === p.role && next.action === p.action) return;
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
    // Oynatma durur. Deney aynı adımdan sürer; dersten geçerken istek adımındaysak istekten, değilse girişten.
    const step = experiment ? player.step : shown.show === 'istek' ? 1 : 0;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (KIMLIK_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(KIMLIK_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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
      {radios<Person>(c.who, PEOPLE, p.who, (x) => strings.scene.people[x], (who) => start({ ...p, who }))}
      <p className="deney-baslik">{c.mfa}</p>
      <div className="deney-secenekler" role="group" aria-label={c.mfa}>
        <button type="button" role="checkbox" aria-checked={p.mfa} className="deney-dugme" onClick={() => start({ ...p, mfa: !p.mfa })}>
          {c.mfaOn}
        </button>
      </div>
      {radios<Role>(c.role, ROLES, p.role, (x) => strings.scene.roles[x], (role) => start({ ...p, role }))}
      {radios<Action>(c.action, ACTIONS, p.action, (x) => strings.scene.actions[x], (action) => start({ ...p, action }))}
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

  const o = outcome(p);
  const card = ((): CardContent | null => {
    if (!active) return null;
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: fill(c.now, { g: c.login[o.session ? 'acik' : 'red'], a: strings.scene.actions[p.action], s: strings.scene.status[o.status] }),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'roller',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.roleCol}</th>
                  {ACTIONS.map((a) => (
                    <th key={a} scope="col">
                      {strings.scene.actions[a]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROLES.map((r) => (
                  <tr key={r}>
                    <th scope="row">{strings.scene.roles[r]}</th>
                    {ACTIONS.map((a) => (
                      <td key={a}>{allowed(r, a) ? c.yes : c.no}</td>
                    ))}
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
      className={narrow ? 'oynatici kimlik dar' : 'oynatici kimlik'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <KimlikSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? KIMLIK_NARROW : KIMLIK_WIDE} labels={strings.scene} />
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
