import type { Timeline } from '@root101/cekirdek';
import type { Selection } from '@root101/cizim';
import { useRef, useState, type ReactNode } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import { frameAt, type ParamValue, type Said, type Stage, type TopicDef, type TopicTexts } from '@/lib/kol.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useCardKey, useNarrow, useStepPlayer } from './usePlayer.ts';

export interface KolPlayerProps {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Sahnedeki parçaların adı ve görevi; anahtarlar konunun parça listesidir.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment<P> {
  readonly p: P;
  readonly stages: readonly Stage<P>[];
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Sahne ayrıca verilir: oynatıcı o anın çerçevesini, solma oranını, seçimi, dar yerleşimi ve alt yazıyı geçirir.
export interface SceneArgs<F> {
  readonly frame: F;
  readonly fade: number;
  readonly selection: Selection;
  readonly narrow: boolean;
  readonly foot: string;
}

// İki kollu deney konularının ortak oynatıcısı: CPU planlama ve bellek yönetimi üniteleri kullanır. Kişi sahnede bir
// parça seçip konunun iki kolunu değiştirir; benzetim baştan kurulur. Her ünitenin oynatıcısı bu bileşeni kendi sahnesiyle,
// her konunun oynatıcısı da ünitenin oynatıcısını konunun tanımı ve metinleriyle çağırır.
export default function KolOynatici<P extends Record<string, ParamValue>, F>({
  def,
  texts,
  kind,
  timeline: lessonTimeline,
  steps: lessonSteps,
  ui,
  sceneTitle,
  parts,
  extras,
  unit,
  partIds,
  renderScene,
}: KolPlayerProps & {
  def: TopicDef<P, F>;
  texts: Readonly<Record<'tr' | 'en', TopicTexts>>;
  kind: string;
  // Ünitenin sınıf adı: plan ya da bellek.
  unit: string;
  partIds: readonly string[];
  renderScene: (args: SceneArgs<F>) => ReactNode;
}) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = texts[lang];
  const c = strings.controls;
  const [lessonStages] = useState(() => def.lesson().stages);
  const [experiment, setExperiment] = useState<Experiment<P> | null>(null);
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
  const f = frameAt(stages, now);
  const p: P = experiment?.p ?? f.stage.p;
  const [rows, cols] = def.levers;

  const start = (next: P) => {
    if (experiment && def.levers.every((l) => next[l.key] === p[l.key])) return;
    const k = count + 1;
    const built = def.experiment(next, `deney${k}-`);
    setCount(k);
    setExperiment({
      p: next,
      stages: built.stages,
      timeline: built.timeline,
      steps: built.timeline.steps.map((x, i) => {
        const t = built.texts[i];
        if (!t) return { id: x.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, strings.names, strings.and);
        return { id: x.id, baslik: r.baslik, metin: localNumbers(r.metin, lang) };
      }),
    });
    // Oynatma durur ve çalışma adımı baştan oynar; deneyin hazırlık adımındaysak orada kalınır.
    const step = experiment ? player.step : 1;
    dispatch({ type: 'pause' });
    setResume({ step, play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && partIds.includes(selected) ? selected : null;
  const selection = {
    selected: active,
    names: Object.fromEntries(partIds.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const optionName = (key: string, o: ParamValue) => c.levers[key]?.options[String(o)] ?? String(o);
  const controls = active ? (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {def.levers.map((l) => (
        <div key={l.key}>
          <p className="deney-baslik">{c.levers[l.key]?.label}</p>
          <div className="deney-secenekler" role="radiogroup" aria-label={c.levers[l.key]?.label}>
            {l.options.map((o) => (
              <button key={o} type="button" role="radio" aria-checked={p[l.key] === o} className="deney-dugme" onClick={() => start({ ...p, [l.key]: o })}>
                {optionName(l.key, o)}
              </button>
            ))}
          </div>
        </div>
      ))}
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

  const cellText = (x: P) => {
    const said: Said = def.cell(x);
    return localNumbers(fill(c.cells[said.key] ?? said.key, said.vars ?? {}), lang);
  };

  const card = ((): CardContent | null => {
    if (!active) return null;
    return { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '', extra: fill(c.now, { r: cellText(p) }) };
  })();

  const tabs: Tab[] = [
    {
      id: 'ayarlar',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          {/* Uzun hücreler dar ekranda kaydırılır; kaydırılan alan klavyeyle de odaklanabilir. */}
          <div className="kaydirma" tabIndex={0} role="region" aria-label={c.table}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{c.levers[rows.key]?.label}</th>
                  {cols.options.map((o) => (
                    <th key={o} scope="col">
                      {optionName(cols.key, o)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.options.map((r) => (
                  <tr key={r}>
                    <th scope="row">{optionName(rows.key, r)}</th>
                    {cols.options.map((o) => (
                      <td key={o}>{cellText({ ...p, [rows.key]: r, [cols.key]: o })}</td>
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
      className={narrow ? `oynatici ${unit} ${kind} dar` : `oynatici ${unit} ${kind}`}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          {renderScene({
            frame: def.frame(f.stage, f.q),
            fade: f.step === 0 ? 1 : Math.max(0.35, f.fade),
            selection,
            narrow,
            foot: strings.foot[f.stage.show],
          })}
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
