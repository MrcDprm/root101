import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { currentFrameRef, terminals } from '@/lib/ag.ts';
import { frameView, type FrameView } from '@/lib/cerceve.ts';
import { JOBS, mapping, mappingFocus, MAPPING_PARTS, type Job, type MappingRun, type MappingSpec } from '@/lib/esleme.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import EslemeSahnesi from '../sahneler/EslemeSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';
import WiresharkPaneli from './WiresharkPaneli.tsx';

interface Props {
  readonly spec: MappingSpec;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  readonly frames: Readonly<Record<string, FrameView>>;
  // Katmanların adı ve görevi: osi-uygulama, tcpip-internet gibi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
  // Dersin işi. Adım metinleri {değişken} yerleri doldurulmamış şablonlardır ve hepsi gelir: işe göre adımlar değişir.
  readonly lab: Job;
  readonly stepTexts: Readonly<Record<string, { readonly baslik: string; readonly metin: string }>>;
}

interface Experiment {
  readonly job: Job;
  readonly run: MappingRun;
  readonly steps: readonly StepText[];
  readonly frames: Readonly<Record<string, FrameView>>;
}

const JOB_LABEL = { web: 'mapJobWeb', dns: 'mapJobDns', ping: 'mapJobPing' } as const;

// OSI ile TCP/IP modelini yan yana eşleyen konunun oynatıcısı. Kişi bir iş seçer, protokoller ve adımlar ona göre yazılır.
export default function EslemeOynatici({ spec: lessonSpec, timeline: lesson, steps: lessonSteps, ui, sceneTitle, frames: lessonFrames, parts, extras, lab, stepTexts }: Props) {
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const spec = experiment?.run.spec ?? lessonSpec;
  const timeline = experiment?.run.timeline ?? lesson;
  const steps = experiment?.steps ?? lessonSteps;
  const frames = experiment?.frames ?? lessonFrames;
  const job = experiment?.job ?? lab;
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);

  const current = steps[player.step];
  const frameRef = currentFrameRef(frame);
  const terms = terminals(frame);
  const names = Object.fromEntries(MAPPING_PARTS.map((id) => [id, parts[id]?.ad ?? id]));
  // Ekran okuyucunun okuduğu ad, kutuda görünen yazıyı da içerir: katmanın adı ve bu işteki protokolleri.
  const labels = Object.fromEntries(MAPPING_PARTS.map((id) => [id, [names[id], ...(spec.protocols[id] ?? [])].join(' ')]));
  const active = selected && names[selected] ? selected : null;

  // İş değişince adımlar yeniden üretilir ve kişi bulunduğu adımda kalır. Dersin işine dönülürse ders gösterilir.
  const change = (next: Job) => {
    const run = mapping(next);
    setExperiment(
      next === lab
        ? null
        : {
            job: next,
            run,
            steps: run.timeline.steps.map((st) => {
              const t = stepTexts[st.id];
              return { id: st.id, baslik: fill(t?.baslik ?? '', run.vars), metin: fill(t?.metin ?? '', run.vars) };
            }),
            frames: Object.fromEntries(Object.entries(run.frames).map(([ref, f]) => [ref, frameView(f, ui.lang === 'en' ? 'en' : 'tr')])),
          },
    );
    // Derse dönünce ilk zaman çizelgesi geri geldiği için oynatıcı sıfırlanmaz; oynatmayı durdurmak iki yolu aynı yapar.
    dispatch({ type: 'pause' });
    setResume({ step: player.step, play: false });
  };

  // İş bütün katmanları etkilediği için seçim her katmanın kartında durur.
  const controls = (
    <div className="deney" role="group" aria-label={ui.labTry}>
      <p className="deney-baslik">{ui.mapJob}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={ui.mapJob}>
        {JOBS.map((j) => (
          <button key={j} type="button" role="radio" aria-checked={job === j} className="deney-dugme" onClick={() => job !== j && change(j)}>
            {ui[JOB_LABEL[j]]}
          </button>
        ))}
      </div>
    </div>
  );
  const notice = experiment ? (
    <p className="deney-notu">
      <span>{ui.labRunning}</span>
      <button type="button" className="deney-dugme" onClick={() => change(lab)}>
        {ui.labBack}
      </button>
    </p>
  ) : undefined;
  const card = ((): CardContent | null => {
    if (!active) return null;
    const protocols = spec.protocols[active] ?? [];
    return {
      kind: 'device',
      title: parts[active]?.ad ?? active,
      text: parts[active]?.rol ?? '',
      extra: protocols.length > 0 ? fill(ui.mapProtocols, { p: protocols.join(', ') }) : ui.mapNoProtocol,
    };
  })();
  const selection = { selected: active, names: labels, onSelect: (id: string) => setSelected((s) => (s === id ? null : id)) };

  const terminalIds = [...new Set(states.flatMap((s) => terminals(s).map((x) => x.id)))];
  const terminalTabs: Tab[] = terminalIds.map((tid) => {
    const term = terms.find((x) => x.id === tid);
    return { id: tid, label: `${ui.terminal} ${term?.title ?? ''}`, empty: !term, node: term ? <TerminalPaneli term={term} ui={ui} /> : <p className="bos">{ui.notYet}</p> };
  });
  const wiresharkTab: Tab[] = [{ id: 'wireshark', label: ui.tabWireshark, empty: !frameRef, node: <WiresharkPaneli frame={frameRef ? frames[frameRef] : undefined} ui={ui} /> }];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici esleme dar' : 'oynatici esleme'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <EslemeSahnesi spec={spec} focus={mappingFocus(frame)} names={names} selection={selection} title={sceneTitle} />
        </div>
      }
      card={
        card ? (
          <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} controls={controls} />
        ) : (
          <p className="ipucu secim-ipucu">{ui.mapLabHint}</p>
        )
      }
      notice={notice}
      step={current}
      player={player}
      dispatch={dispatch}
      steps={steps}
      heading={extras.heading}
      selectedId={active}
      stepIndex={player.step}
      focusKey={`${player.step}`}
      tabs={[...wiresharkTab, ...terminalTabs, ...extraTabs(extras, ui)]}
      ui={ui}
    />
  );
}
