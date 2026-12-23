import type { Timeline } from '@root101/cekirdek';
import { useEffect, useRef, useState } from 'react';
import { currentFrameRef, terminals } from '@/lib/ag.ts';
import { frameView, type FrameView } from '@/lib/cerceve.ts';
import { renderPart, renderText } from '@/lib/deney.ts';
import { controlsOf, runSeqLab, type SeqLab, type SeqParams } from '@/lib/sira-senaryo.ts';
import { seqLabTexts } from '@/i18n/sira-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { DRAWN, sequenceLayout, sequenceView, type SequenceSpec } from '@/lib/sira.ts';
import SiraSemasi from '../sahneler/SiraSemasi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';
import WiresharkPaneli from './WiresharkPaneli.tsx';

interface Props {
  readonly sequence: SequenceSpec;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  readonly frames?: Readonly<Record<string, FrameView>>;
  readonly devices?: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
  readonly frameNames?: Readonly<Record<string, string>>;
  // Durum adlarının açıklamaları, örneğin SYN-SENT için.
  readonly stateTexts?: Readonly<Record<string, string>>;
  // Varsa kullanıcı pencereyi, yöntemi ve kaybolan okları değiştirip konuşmayı yeniden oynatır.
  readonly lab?: SeqLab;
  // Çözümlü soru, sorular ve konu hakkında; sekme olarak görünür.
  readonly extras: TopicExtras;
}

// Kullanıcının ayarlarıyla baştan simüle edilen konuşma.
interface Experiment {
  readonly params: SeqParams;
  readonly spec: SequenceSpec;
  readonly timeline: Timeline;
  readonly texts: readonly StepText[];
  readonly frames: Readonly<Record<string, FrameView>>;
  readonly frameNames: Readonly<Record<string, string>>;
  readonly count: number;
}

// İki cihaz arasındaki mesaj sırasıyla anlatılan konuların oynatıcısı, örneğin TCP bağlantısı.
export default function SiraOynatici({
  sequence: lessonSequence,
  timeline: lesson,
  steps: lessonSteps,
  ui,
  sceneTitle,
  frames: lessonFrames = {},
  devices = {},
  details = {},
  frameNames: lessonFrameNames = {},
  stateTexts = {},
  lab,
  extras,
}: Props) {
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const timeline = experiment?.timeline ?? lesson;
  const steps = experiment?.texts ?? lessonSteps;
  const frames = experiment ? { ...lessonFrames, ...experiment.frames } : lessonFrames;
  const frameNames = experiment ? { ...lessonFrameNames, ...experiment.frameNames } : lessonFrameNames;
  const strings = seqLabTexts[ui.lang === 'en' ? 'en' : 'tr'];
  // Veri bağı deneyinde başlıktaki pencere ve tampon yazısı ayara ve dile göre yazılır; diğerlerinde adresler aynen kalır.
  const lanesFor = (p: SeqParams) =>
    lessonSequence.lanes.map((lane) => {
      if (!lab || lab.kind !== 'reliable' || lab.tcp) return lane;
      const n = Number(p.window);
      if (lane.id === lab.sender) return { ...lane, address: fill(strings.lanes.pencere, { n }) };
      return { ...lane, address: p.mode === 'sr' ? fill(strings.lanes.tampon, { n }) : strings.lanes.siradaki };
    }) as unknown as SequenceSpec['lanes'];
  const sequence = experiment?.spec ?? (lab ? { ...lessonSequence, lanes: lanesFor(lab.lesson) } : lessonSequence);
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState(-1);

  // Ayarlar değişince konuşma baştan simüle edilir. focus verilmişse oynatıcı o okun çizildiği adımdan devam eder.
  const params = experiment?.params ?? lab?.lesson;
  const laneNames = Object.fromEntries(Object.entries(devices).map(([id, d]) => [id, d.ad]));
  const start = (next: SeqParams, focus?: string) => {
    if (!lab) return;
    const count = (experiment?.count ?? 0) + 1;
    const run = runSeqLab(lab, next, { ...lessonSequence, lanes: lanesFor(next) }, `deney${count}`);
    setExperiment({
      params: next,
      spec: run.spec,
      timeline: run.timeline,
      texts: run.timeline.steps.map((s, i) => {
        const t = run.texts[i];
        return { id: s.id, ...(t ? renderText(t, strings.steps, laneNames, strings.and) : { baslik: '', metin: '' }) };
      }),
      frames: Object.fromEntries(Object.entries(run.frames).map(([ref, f]) => [ref, frameView(f, ui.lang === 'en' ? 'en' : 'tr')])),
      frameNames: Object.fromEntries(Object.entries(run.frameNames).map(([ref, part]) => [ref, renderPart(part, strings.steps, laneNames, strings.and)])),
      count,
    });
    setResume({ step: focus !== undefined ? (run.stepOf[focus] ?? 0) : 0, play: true });
  };
  const backToLesson = () => {
    setExperiment(null);
    setResume({ step: 0, play: false });
  };

  const layout = sequenceLayout(sequence, narrow);
  // Şema kutuya sığmak için çok küçülecekse, örneğin uzun bir deneyde, okunur boyda çizilir ve kutusunda kayar.
  const sceneBox = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = sceneBox.current?.parentElement;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry?.contentRect.width ?? 0, height: entry?.contentRect.height ?? 0 }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const long = !narrow && box.height > 0 && Math.min(box.width / layout.width, box.height / layout.height) < 0.75;
  const view = sequenceView(frame);
  const terms = terminals(frame);
  const current = steps[player.step];
  const frameRef = currentFrameRef(frame);

  const deviceName = (id: string) => devices[id]?.ad ?? id;
  const headers = Object.fromEntries(sequence.lanes.map((lane) => [lane.id, deviceName(lane.id)]));
  const arrows = view.messages.filter((m) => m.t > DRAWN);
  const shown = view.states.filter((s) => s.opacity > 0);
  const titles: Record<string, string> = { ...headers };
  for (const m of arrows) titles[m.id] = (m.frame && frameNames[m.frame]) || m.label;
  for (const s of shown) titles[s.id] = fill(ui.stateName, { state: s.text, device: deviceName(s.lane) });
  // Ekran okuyucunun okuduğu ad, parçanın üstünde görünen yazıyı da içerir.
  const names: Record<string, string> = { ...titles };
  for (const lane of sequence.lanes) names[lane.id] = `${deviceName(lane.id)} ${lane.address}`;
  for (const m of arrows) if (titles[m.id] !== m.label) names[m.id] = `${titles[m.id]}, ${m.label}`;

  // Seçilen ok ya da durum bu adımda henüz yoksa seçim de görünmez.
  const active = selected && names[selected] ? selected : null;
  const card = ((): CardContent | null => {
    if (!active) return null;
    const lane = sequence.lanes.find((x) => x.id === active);
    if (lane) {
      const info = details[active];
      return {
        kind: 'device',
        title: deviceName(active),
        text: devices[active]?.rol ?? '',
        ...(info?.ip ? { ip: info.ip } : {}),
        ...(info?.mac ? { mac: info.mac } : {}),
        extra: fill(ui.portInfo, { address: lane.address }),
      };
    }
    const state = shown.find((s) => s.id === active);
    if (state) return { kind: 'device', title: titles[active] ?? '', text: stateTexts[state.text] ?? '' };
    const m = arrows.find((x) => x.id === active);
    return { kind: 'packet', title: titles[active] ?? '', layers: m?.frame ? (frames[m.frame]?.layers.map((x) => x.title) ?? []) : [] };
  })();
  // Telefonda adım değiştikten sonra aynı parçaya dokunmak kartı yeniden açar.
  const selection = {
    selected: active,
    names,
    onSelect: (id: string) => {
      const reopen = narrow && selectedStep !== player.step;
      // Bir parçayı incelemek ya da değiştirmek için seçen kişi için oynatma durur; kart adım değişince kapanmaz.
      dispatch({ type: 'pause' });
      setSelectedStep(player.step);
      setSelected((s) => (s === id && !reopen ? null : id));
    },
  };
  const labKey = active ? frame[active]?.lab : undefined;
  const controls =
    lab && params && active ? (
      typeof labKey === 'string' ? (
        <div className="deney" role="group" aria-label={ui.labTry}>
          <div className="deney-secenekler">
            <button
              type="button"
              className="deney-dugme birincil"
              onClick={() => start({ ...params, lost: params.lost.includes(labKey) ? params.lost.filter((k) => k !== labKey) : [...params.lost, labKey] }, labKey)}
            >
              {params.lost.includes(labKey) ? ui.seqLabKeep : ui.seqLabLose}
            </button>
          </div>
        </div>
      ) : sequence.lanes.some((lane) => lane.id === active) ? (
        <SiraDeneyPaneli lab={lab} params={params} ui={ui} strings={strings} onChange={(next) => start(next)} />
      ) : null
    ) : null;
  const notice = experiment ? (
    <p className="deney-notu">
      <span>{ui.labRunning}</span>
      <button type="button" className="deney-dugme" onClick={backToLesson}>
        {ui.labBack}
      </button>
    </p>
  ) : null;

  const terminalIds = [...new Set(states.flatMap((s) => terminals(s).map((x) => x.id)))];
  const terminalTabs: Tab[] = terminalIds.map((tid) => {
    const term = terms.find((x) => x.id === tid);
    const title = term?.title ?? states.flatMap((s) => terminals(s)).find((x) => x.id === tid)?.title ?? '';
    return { id: tid, label: `${ui.terminal} ${title}`, empty: !term, node: term ? <TerminalPaneli term={term} ui={ui} /> : <p className="bos">{ui.notYet}</p> };
  });
  const wiresharkTab: Tab[] = Object.keys(frames).length > 0 ? [{ id: 'wireshark', label: ui.tabWireshark, empty: !frameRef, node: <WiresharkPaneli frame={frameRef ? frames[frameRef] : undefined} ui={ui} /> }] : [];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici sira dar' : 'oynatici sira'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div ref={sceneBox} className={long ? 'sahne uzun' : 'sahne'}>
          <SiraSemasi spec={sequence} layout={layout} view={view} names={headers} title={sceneTitle} selection={selection} />
        </div>
      }
      card={card ? <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} controls={controls} /> : <p className="ipucu secim-ipucu">{lab ? ui.seqLabHint : ui.sequenceHint}</p>}
      notice={notice}
      step={current}
      player={player}
      dispatch={dispatch}
      steps={steps}
      heading={extras.heading}
      selectedId={active}
      selectKey={selectedStep}
      onDismissCard={() => setSelected(null)}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={[...wiresharkTab, ...terminalTabs, ...extraTabs(extras, ui)]}
      ui={ui}
    />
  );
}

// Şemadaki bir cihaz seçilince açılan ayarlar; hangi ayarların olduğu deneyin türüne göre değişir.
function SiraDeneyPaneli({
  lab,
  params,
  ui,
  strings,
  onChange,
}: {
  lab: SeqLab;
  params: SeqParams;
  ui: UiStrings;
  strings: (typeof seqLabTexts)['tr' | 'en'];
  onChange: (p: SeqParams) => void;
}) {
  const controls: Readonly<Record<string, string>> = strings.controls;
  const options: Readonly<Record<string, string>> = strings.options;
  return (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {controlsOf(lab).map((c) => {
        const title = controls[c.param] ?? c.param;
        return (
          <div key={c.param}>
            <p className="deney-baslik">{title}</p>
            <div className="deney-secenekler" role="radiogroup" aria-label={title}>
              {c.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={params[c.param] === o}
                  className="deney-dugme"
                  onClick={() => params[c.param] !== o && onChange({ ...params, [c.param]: o })}
                >
                  {typeof o === 'number' ? String(o) : (options[o] ?? o)}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {params.lost.length > 0 && (
        <div className="deney-secenekler">
          <button type="button" className="deney-dugme" onClick={() => onChange({ ...params, lost: [] })}>
            {ui.seqLabClear}
          </button>
        </div>
      )}
    </div>
  );
}
