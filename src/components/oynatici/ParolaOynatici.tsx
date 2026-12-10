import type { Timeline } from '@root101/cekirdek';
import { useEffect, useRef, useState } from 'react';
import { renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  crack,
  DENIZ_OPTIONS,
  experiment as buildExperiment,
  fallen,
  frameAt,
  lesson,
  LESSON_STAGES,
  METHODS,
  PAROLA_NARROW,
  PAROLA_WIDE,
  passwordOf,
  storedValue,
  USERS,
  valueKey,
  type DenizPassword,
  type Method,
  type Params,
  type Stage,
  type User,
} from '@/lib/parola.ts';
import { makeHasher, type HashJob } from '@/lib/parola-sira.ts';
import { parolaLabTexts } from '@/i18n/parola-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import ParolaSahnesi, { PAROLA_PARTS } from '../sahneler/ParolaSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: yöntem düğmeleri, veritabanı, saldırgan ve Deniz'in parolası.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Bir ayarın dört kullanıcısı için hesaplanacak değerler.
const jobsOf = (p: Params): HashJob[] => USERS.map((u) => ({ method: p.method, user: u, password: passwordOf(u, p.deniz) }));

// Parola saklama konusunun oynatıcısı. Kişi saklama yolunu ve Deniz'in parolasını seçer. Saklanan değerler tarayıcıda
// Web Crypto ile hesaplanır; PBKDF2 bilerek yavaş olduğu için hesaplanana kadar satırda üç nokta görünür. Hesap hata
// verirse satırda hesaplanamadığı yazar.
export default function ParolaOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = parolaLabTexts[lang];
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
  const p: Params = experiment?.p ?? frameAt(stages, now).stage.p;

  // Hesaplanan değerler. Sıra bileşenin dışındaki bir yardımcıdadır; değer geldikçe buraya yazılır.
  const [cache, setCache] = useState<Readonly<Record<string, string | null>>>({});
  const [hasher] = useState(() =>
    makeHasher(
      (j) => storedValue(j.method, j.user, j.password),
      (key, value) => setCache((m) => ({ ...m, [key]: value })),
    ),
  );
  useEffect(() => {
    // Açılışta dersin bütün adımları sırayla hazırlanır.
    hasher.start();
    hasher.add(LESSON_STAGES.flatMap((s) => jobsOf(s.p)));
    return () => hasher.stop();
  }, [hasher]);
  const { method, deniz } = p;
  useEffect(() => {
    // Ekrandaki ayar sıranın önüne geçer.
    hasher.add(jobsOf({ method, deniz }), true);
  }, [hasher, method, deniz]);
  const values = Object.fromEntries(USERS.map((u) => [u, cache[valueKey(p.method, u, passwordOf(u, p.deniz))]])) as Partial<Record<User, string | null>>;

  const start = (next: Params) => {
    if (experiment && next.method === p.method && next.deniz === p.deniz) return;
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
    // Oynatma durur. Deney sürüyorsa aynı adımdan, dersten geçerken sızıntıdan sürer.
    dispatch({ type: 'pause' });
    setResume({ step: experiment ? player.step : 1, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (PAROLA_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(PAROLA_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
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
      {radios<Method>(c.method, METHODS, p.method, (m) => strings.scene.methods[m], (method) => start({ ...p, method }))}
      {radios<DenizPassword>(c.deniz, DENIZ_OPTIONS, p.deniz, (x) => x, (deniz) => start({ ...p, deniz }))}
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

  const down = USERS.filter((u) => fallen(crack(p.method, passwordOf(u, p.deniz)))).length;
  const card = ((): CardContent | null => {
    if (!active) return null;
    return { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '', extra: fill(c.now, { n: down }) };
  })();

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
                  <th scope="col">{c.cols.method}</th>
                  <th scope="col">{c.cols.same}</th>
                  <th scope="col">{c.cols.table}</th>
                  <th scope="col">{c.cols.speed}</th>
                </tr>
              </thead>
              <tbody>
                {METHODS.map((m) => (
                  <tr key={m}>
                    <th scope="row">{strings.scene.methods[m]}</th>
                    <td>{c.rows[m].same}</td>
                    <td>{c.rows[m].table}</td>
                    <td>{c.rows[m].speed}</td>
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
      className={narrow ? 'oynatici parola dar' : 'oynatici parola'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <ParolaSahnesi
            stages={stages}
            now={now}
            selection={selection}
            title={sceneTitle}
            layout={narrow ? PAROLA_NARROW : PAROLA_WIDE}
            labels={strings.scene}
            values={values}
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
