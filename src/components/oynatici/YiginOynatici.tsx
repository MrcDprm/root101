import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { currentFrameRef, terminals } from '@/lib/ag.ts';
import { frameView, type FrameView } from '@/lib/cerceve.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { encapsulation, type EncapParams, type EncapRun } from '@/lib/kapsulleme.ts';
import { SIDES, stackView, stackViewBox, type StackSpec } from '@/lib/yigin.ts';
import YiginSahnesi from '../sahneler/YiginSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';
import WiresharkPaneli from './WiresharkPaneli.tsx';

interface Props {
  readonly stack: StackSpec;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  readonly frames?: Readonly<Record<string, FrameView>>;
  // Katmanların ve başlık bloklarının adı ve görevi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
  // Veri biriminin adları: mesaj, segment, datagram, çerçeve, bitler.
  readonly unitNames: Readonly<Record<string, string>>;
  // Çözümlü soru, sorular ve konu hakkında; sekme olarak görünür.
  readonly extras: TopicExtras;
  // Varsa kişi protokolleri değiştirir. Adım metinleri {değişken} yerleri doldurulmamış şablonlardır.
  readonly lab?: EncapParams;
  readonly stepTexts?: Readonly<Record<string, { readonly baslik: string; readonly metin: string }>>;
}

interface Experiment {
  readonly params: EncapParams;
  readonly run: EncapRun;
  readonly steps: readonly StepText[];
  readonly frames: Readonly<Record<string, FrameView>>;
}

// Kapsülleme gibi katmanlar arasında gezen veriyle anlatılan konuların oynatıcısı.
export default function YiginOynatici({
  stack: lessonStack,
  timeline: lesson,
  steps: lessonSteps,
  ui,
  sceneTitle,
  frames: lessonFrames = {},
  parts,
  details: lessonDetails = {},
  unitNames,
  extras,
  lab,
  stepTexts = {},
}: Props) {
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const stack = experiment?.run.stack ?? lessonStack;
  const timeline = experiment?.run.timeline ?? lesson;
  const steps = experiment?.steps ?? lessonSteps;
  const frames = experiment?.frames ?? lessonFrames;
  const details = experiment?.run.details ?? lessonDetails;
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);

  const view = stackView(stack, frame);
  const current = steps[player.step];
  const frameRef = currentFrameRef(frame);
  const terms = terminals(frame);
  const sideName = { gonderen: ui.sender, alici: ui.receiver } as const;

  // Seçilebilen parçalar: iki taraftaki katman kutuları ve görünen başlık blokları.
  // Ekran okuyucunun okuduğu ad, kutuda görünen yazıyı da içerir.
  const names: Record<string, string> = {};
  for (const side of SIDES) for (const l of stack.layers) names[`${side}-${l}`] = `${parts[l]?.ad ?? l}, ${sideName[side]}`;
  const shownBlocks = view.pdu && !view.pdu.bits ? view.blocks.filter((b) => b.opacity >= 0.5) : [];
  for (const b of shownBlocks) {
    const spec = stack.blocks.find((x) => x.id === b.id);
    if (spec) names[`blok-${b.id}`] = `${spec.name} ${spec.bytes} B, ${parts[b.id]?.ad ?? b.id}`;
  }
  const active = selected && names[selected] ? selected : null;

  // Protokol değişince adımlar yeniden üretilir ve kişi bulunduğu adımda kalır. Ders protokollerine dönülürse ders gösterilir.
  const params = experiment?.params ?? lab;
  const change = (next: EncapParams) => {
    if (!lab) return;
    const run = encapsulation(next);
    const lessonAgain = next.app === lab.app && next.ip === lab.ip;
    setExperiment(
      lessonAgain
        ? null
        : {
            params: next,
            run,
            steps: run.timeline.steps.map((st) => {
              const t = stepTexts[st.id];
              return { id: st.id, baslik: fill(t?.baslik ?? '', run.vars), metin: fill(t?.metin ?? '', run.vars) };
            }),
            frames: Object.fromEntries(Object.entries(run.frames).map(([ref, f]) => [ref, frameView(f, ui.lang === 'en' ? 'en' : 'tr')])),
          },
    );
    // Yeni bir deneyde oynatıcı resume ile aynı adımda durur. Derse dönünce ise ilk zaman çizelgesi geri geldiği için
    // oynatıcı sıfırlanmaz, adım zaten aynıdır; oynatmayı burada durdurmak iki yolu aynı yapar.
    dispatch({ type: 'pause' });
    setResume({ step: player.step, play: false });
    // Seçili blok değişen protokolün bloğuysa kart yenisinde açık kalır, örneğin TCP seçiliyken UDP.
    if (active?.startsWith('blok-')) {
      const layer = stack.blocks.find((b) => `blok-${b.id}` === active)?.layer;
      const same = layer && layer !== 'bag' ? run.stack.blocks.find((b) => b.layer === layer) : undefined;
      if (same) setSelected(`blok-${same.id}`);
    }
  };
  const backToLesson = () => lab && change(lab);
  // Seçilen parçanın değiştirdiği protokol: uygulama ve taşıma birlikte, ağ katmanında IP sürümü.
  const layerOf = (id: string) => (id.startsWith('blok-') ? stack.blocks.find((b) => `blok-${b.id}` === id)?.layer : id.split('-')[1]);
  const lever = active ? layerOf(active) : undefined;
  const controls =
    params && (lever === 'uygulama' || lever === 'tasima' || lever === 'ag') ? (
      <div className="deney" role="group" aria-label={ui.labTry}>
        <div className="deney-secenekler">
          <button
            type="button"
            className="deney-dugme birincil"
            onClick={() =>
              change(lever === 'ag' ? { ...params, ip: params.ip === 4 ? 6 : 4 } : { ...params, app: params.app === 'http' ? 'dns' : 'http' })
            }
          >
            {lever === 'ag' ? (params.ip === 4 ? ui.encapToIpv6 : ui.encapToIpv4) : params.app === 'http' ? ui.encapToDns : ui.encapToHttp}
          </button>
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
    if (active.startsWith('blok-')) {
      const id = active.slice(5);
      const spec = stack.blocks.find((x) => x.id === id);
      return { kind: 'device', title: parts[id]?.ad ?? id, text: parts[id]?.rol ?? '', extra: fill(ui.byteCount, { n: spec?.bytes ?? 0 }) };
    }
    const [side, layer] = active.split('-') as [keyof typeof sideName, string];
    return { kind: 'device', title: `${parts[layer]?.ad ?? layer}, ${sideName[side]}`, text: parts[layer]?.rol ?? '' };
  })();
  const selection = { selected: active, names, onSelect: (id: string) => setSelected((s) => (s === id ? null : id)) };
  const sideLabels = {
    gonderen: { name: ui.sender, ip: details.gonderen?.ip ?? '' },
    alici: { name: ui.receiver, ip: details.alici?.ip ?? '' },
  };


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
      className={narrow ? 'oynatici yigin dar' : 'oynatici yigin'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <YiginSahnesi
            spec={stack}
            view={view}
            viewBox={narrow ? stackViewBox(stack, view) : undefined}
            layerNames={Object.fromEntries(stack.layers.map((l) => [l, parts[l]?.ad ?? l]))}
            sideLabels={sideLabels}
            pduName={view.pdu ? (unitNames[view.pdu.name] ?? view.pdu.name) : ''}
            selection={selection}
            title={sceneTitle}
          />
        </div>
      }
      card={
        card ? (
          <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} controls={controls} />
        ) : (
          <p className="ipucu secim-ipucu">{lab ? ui.stackLabHint : ui.stackHint}</p>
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
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={[...wiresharkTab, ...terminalTabs, ...extraTabs(extras, ui)]}
      ui={ui}
    />
  );
}
