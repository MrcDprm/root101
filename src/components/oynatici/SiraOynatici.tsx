import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { currentFrameRef, terminals } from '@/lib/ag.ts';
import type { FrameView } from '@/lib/cerceve.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { DRAWN, sequenceLayout, sequenceView, type SequenceSpec } from '@/lib/sira.ts';
import SiraSemasi from '../sahneler/SiraSemasi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import Kontroller, { type StepText } from './Kontroller.tsx';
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
  // Çözümlü soru, sorular ve konu hakkında; sekme olarak görünür.
  readonly extras: TopicExtras;
}

// İki cihaz arasındaki mesaj sırasıyla anlatılan konuların oynatıcısı, örneğin TCP bağlantısı.
export default function SiraOynatici({
  sequence,
  timeline,
  steps,
  ui,
  sceneTitle,
  frames = {},
  devices = {},
  details = {},
  frameNames = {},
  stateTexts = {},
  extras,
}: Props) {
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline);
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);

  const layout = sequenceLayout(sequence, narrow);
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
  const selection = { selected: active, names, onSelect: (id: string) => setSelected((s) => (s === id ? null : id)) };
  const hasFrames = Object.keys(frames).length > 0;


  const terminalIds = [...new Set(states.flatMap((s) => terminals(s).map((x) => x.id)))];
  const terminalTabs: Tab[] = terminalIds.map((tid) => {
    const term = terms.find((x) => x.id === tid);
    const title = term?.title ?? states.flatMap((s) => terminals(s)).find((x) => x.id === tid)?.title ?? '';
    return { id: tid, label: `${ui.terminal} ${title}`, empty: !term, node: term ? <TerminalPaneli term={term} ui={ui} /> : <p className="bos">{ui.notYet}</p> };
  });
  const wiresharkTab: Tab[] = Object.keys(frames).length > 0 ? [{ id: 'wireshark', label: ui.wireshark, empty: !frameRef, node: <WiresharkPaneli frame={frameRef ? frames[frameRef] : undefined} ui={ui} /> }] : [];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici sira dar' : 'oynatici sira'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <SiraSemasi spec={sequence} layout={layout} view={view} names={headers} title={sceneTitle} selection={selection} />
        </div>
      }
      card={card ? <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} /> : <p className="ipucu secim-ipucu">{ui.sequenceHint}</p>}
      step={current}
      controls={<Kontroller player={player} dispatch={dispatch} steps={steps} ui={ui} />}
      selectedId={active}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={[...wiresharkTab, ...terminalTabs, ...extraTabs(extras, ui)]}
      ui={ui}
    />
  );
}
