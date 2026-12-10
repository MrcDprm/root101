import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  ATTACKS,
  DEFENSES,
  experiment as buildExperiment,
  frameAt,
  has,
  lesson,
  normalize,
  outcome,
  UCLU_NARROW,
  UCLU_WIDE,
  type Attack,
  type Defense,
  type Params,
  type Stage,
} from '@/lib/uclu.ts';
import { ucluLabTexts } from '@/i18n/uclu-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import UcluSahnesi, { UCLU_PARTS } from '../sahneler/UcluSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: ilkeler, doktor, saldırgan, sunucu ve önlemler.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly p: Params;
  readonly stages: readonly Stage[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Her saldırının bozduğu ilke ve onu koruyan önlem; tablo sekmesi bunu gösterir.
const TABLE: readonly { readonly attack: Exclude<Attack, 'yok'>; readonly pillar: 'gizlilik' | 'butunluk' | 'erisilebilirlik'; readonly defense: Defense }[] = [
  { attack: 'dinleme', pillar: 'gizlilik', defense: 'sifreleme' },
  { attack: 'degistirme', pillar: 'butunluk', defense: 'mac' },
  { attack: 'engelleme', pillar: 'erisilebilirlik', defense: 'yedek' },
];

// Gizlilik, bütünlük, erişilebilirlik konusunun oynatıcısı. Kişi saldırıyı seçer ve önlemleri açıp kapatır; benzetim
// kaydın yolculuğunu ve üç ilkenin durumunu yeniden üretir.
export default function UcluOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = ucluLabTexts[lang];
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
    const q = { attack: next.attack, defenses: normalize(next.defenses) };
    if (experiment && q.attack === experiment.p.attack && q.defenses.join() === experiment.p.defenses.join()) return;
    const k = count + 1;
    const built = buildExperiment(q, `deney${k}-`);
    setCount(k);
    setExperiment({
      p: built.p,
      stages: built.stages,
      timeline: built.timeline,
      steps: built.timeline.steps.map((x, i) => {
        const t = built.texts[i];
        if (!t) return { id: x.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, strings.names, strings.and);
        return { id: x.id, baslik: localNumbers(r.baslik, lang), metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur; deney kaydın yolculuğundan başlar, kişi zaten sonuç adımındaysa orada kalır.
    const step = experiment ? player.step : 0;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const toggle = (d: Defense) => start({ attack: p.attack, defenses: has(p, d) ? p.defenses.filter((x) => x !== d) : [...p.defenses, d] });
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (UCLU_PARTS as readonly string[]).includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(UCLU_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  // Her parça aynı ayarları açar: saldırı seçimi ve önlem anahtarları.
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      <p className="deney-baslik">{c.attack}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={c.attack}>
        {ATTACKS.map((a) => (
          <button key={a} type="button" role="radio" aria-checked={p.attack === a} className="deney-dugme" onClick={() => start({ attack: a, defenses: p.defenses })}>
            {c.attacks[a]}
          </button>
        ))}
      </div>
      <p className="deney-baslik">{c.defenses}</p>
      <div className="deney-secenekler" role="group" aria-label={c.defenses}>
        {DEFENSES.map((d) => (
          <button key={d} type="button" role="checkbox" aria-checked={has(p, d)} className="deney-dugme" onClick={() => toggle(d)}>
            {c.defenseNames[d]}
          </button>
        ))}
      </div>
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
    const o = outcome(p);
    return {
      kind: 'device' as const,
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: fill(c.now, { g: c.states[o.pillars.gizlilik], b: c.states[o.pillars.butunluk], e: c.states[o.pillars.erisilebilirlik] }),
    };
  })();

  const tabs: Tab[] = [
    {
      id: 'saldirilar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.cols.attack}</th>
                  <th scope="col">{c.cols.pillar}</th>
                  <th scope="col">{c.cols.defense}</th>
                </tr>
              </thead>
              <tbody>
                {TABLE.map((r) => (
                  <tr key={r.attack}>
                    <th scope="row">{c.attacks[r.attack]}</th>
                    <td>{strings.scene.pillars[r.pillar]}</td>
                    <td>{c.defenseNames[r.defense]}</td>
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
      className={narrow ? 'oynatici uclu dar' : 'oynatici uclu'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <UcluSahnesi stages={stages} now={now} selection={selection} title={sceneTitle} layout={narrow ? UCLU_NARROW : UCLU_WIDE} labels={strings.scene} />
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
