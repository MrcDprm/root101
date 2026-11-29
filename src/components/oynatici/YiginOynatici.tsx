import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { currentFrameRef, terminals } from '@/lib/ag.ts';
import type { FrameView } from '@/lib/cerceve.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { LAYER_IDS, SIDES, stackView, stackViewBox, type StackSpec } from '@/lib/yigin.ts';
import YiginSahnesi from '../sahneler/YiginSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Kontroller, { type StepText } from './Kontroller.tsx';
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
}

// Kapsülleme gibi katmanlar arasında gezen veriyle anlatılan konuların oynatıcısı.
export default function YiginOynatici({ stack, timeline, steps, ui, sceneTitle, frames = {}, parts, details = {}, unitNames }: Props) {
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline);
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
  for (const side of SIDES) for (const l of LAYER_IDS) names[`${side}-${l}`] = `${parts[l]?.ad ?? l}, ${sideName[side]}`;
  const shownBlocks = view.pdu && !view.pdu.bits ? view.blocks.filter((b) => b.opacity >= 0.5) : [];
  for (const b of shownBlocks) {
    const spec = stack.blocks.find((x) => x.id === b.id);
    if (spec) names[`blok-${b.id}`] = `${spec.name} ${spec.bytes} B, ${parts[b.id]?.ad ?? b.id}`;
  }
  const active = selected && names[selected] ? selected : null;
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

  return (
    <section ref={rootRef} className={narrow ? 'oynatici yigin dar' : 'oynatici yigin'} tabIndex={0} onKeyDown={onKeyDown} aria-label={sceneTitle}>
      <div className="sahne">
        <YiginSahnesi
          spec={stack}
          view={view}
          viewBox={narrow ? stackViewBox(view) : undefined}
          layerNames={Object.fromEntries(LAYER_IDS.map((l) => [l, parts[l]?.ad ?? l]))}
          sideLabels={sideLabels}
          pduName={view.pdu ? (unitNames[view.pdu.name] ?? view.pdu.name) : ''}
          selection={selection}
          title={sceneTitle}
        />
      </div>
      {card ? <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} /> : <p className="ipucu secim-ipucu">{ui.stackHint}</p>}

      <div className="aciklama" aria-live="polite">
        <h2>{current?.baslik}</h2>
        <p>{current?.metin}</p>
      </div>

      <Kontroller player={player} dispatch={dispatch} steps={steps} ui={ui} />

      <div className="paneller">
        {terms.map((t) => (
          <TerminalPaneli key={t.id} term={t} ui={ui} />
        ))}
        {Object.keys(frames).length > 0 && <WiresharkPaneli frame={frameRef ? frames[frameRef] : undefined} ui={ui} />}
      </div>
      <p className="ipucu klavye">{ui.keyboardHint}</p>
    </section>
  );
}
