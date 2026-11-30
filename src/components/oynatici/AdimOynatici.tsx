import { easeInOutCubic, type Timeline } from '@root101/cekirdek';
import { isSelectable, Scene, type SceneSpec } from '@root101/cizim';
import { useMemo, useRef, useState } from 'react';
import { currentFrameRef, frameToScene, macRows, terminals, translateLabels } from '@/lib/ag.ts';
import { lerpRect, stepFocusRects, tagScaleFor } from '@/lib/odak.ts';
import type { FrameView } from '@/lib/cerceve.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';
import WiresharkPaneli from './WiresharkPaneli.tsx';

export type { StepText } from './Kontroller.tsx';

interface Props {
  readonly scene: SceneSpec;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Konunun çerçeveleri; boşsa Wireshark paneli gösterilmez.
  readonly frames?: Readonly<Record<string, FrameView>>;
  // Sahnede tıklanan parçanın bilgi kartı için: cihaz adları ve rolleri, adresler, çerçeve adları.
  readonly devices?: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
  readonly frameNames?: Readonly<Record<string, string>>;
  // Paket etiketlerinin bu dildeki karşılıkları.
  readonly labels?: Readonly<Record<string, string>>;
  // Çözümlü soru, sorular ve konu hakkında; sekme olarak görünür.
  readonly extras: TopicExtras;
}

// Masa sahnesi olan ağ konularının oynatıcısı.
export default function AdimOynatici({ scene, timeline, steps, ui, sceneTitle, frames = {}, devices = {}, details = {}, frameNames = {}, labels = {}, extras }: Props) {
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline);
  const focus = useMemo(() => stepFocusRects(scene, timeline), [scene, timeline]);
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);

  const spec = translateLabels(frameToScene(scene, frame), labels);
  const rows = macRows(frame);
  const terms = terminals(frame);
  const hasMacTable = useMemo(() => states.some((s) => macRows(s).length > 0), [states]);
  const current = steps[player.step];
  const frameRef = currentFrameRef(frame);
  const packetFrame = (id: string) => {
    const ref = frame[id]?.frame;
    return typeof ref === 'string' ? ref : undefined;
  };
  // Switch kasası o adımda hub olarak çiziliyorsa adı ve rolü dil dosyasındaki hub kaydından gelir.
  const textId = (id: string) => (spec.devices.find((d) => d.id === id)?.model === 'hub' && devices.hub ? 'hub' : id);
  const deviceName = (id: string) => devices[textId(id)]?.ad ?? id;
  const names: Record<string, string> = {};
  for (const d of scene.devices) if (devices[d.id]) names[d.id] = deviceName(d.id);
  for (const c of scene.cables) names[c.id] = fill(ui.cableName, { from: deviceName(c.from) });
  for (const p of spec.packets) {
    const ref = packetFrame(p.id);
    // Çerçevesi olmayan paket, örneğin çakışmadaki bozuk sinyal, üstündeki yazıyla adlandırılır; ekran okuyucu da aynısını okur.
    names[p.id] = (ref && frameNames[ref]) || p.label || ui.packetName;
  }
  // Seçilen paket bu adımda kaybolduysa seçim de görünmez olur.
  const active = selected && isSelectable(spec, selected) && names[selected] ? selected : null;
  const card = ((): CardContent | null => {
    if (!active) return null;
    const device = scene.devices.find((d) => d.id === active);
    if (device) {
      const info = details[active];
      const extra = device.kind === 'switch' && textId(active) !== 'hub' ? fill(ui.macCount, { n: rows.length }) : undefined;
      return {
        kind: 'device',
        title: deviceName(active),
        text: devices[textId(active)]?.rol ?? '',
        ...(info?.ip ? { ip: info.ip } : {}),
        ...(info?.mac ? { mac: info.mac } : {}),
        ...(extra ? { extra } : {}),
      };
    }
    const cable = scene.cables.find((c) => c.id === active);
    if (cable) return { kind: 'cable', title: names[active] ?? '', from: deviceName(cable.from), port: cable.port ?? 0 };
    const ref = packetFrame(active);
    return { kind: 'packet', title: names[active] ?? '', layers: ref ? (frames[ref]?.layers.map((l) => l.title) ?? []) : [] };
  })();
  const selection = {
    selected: active,
    names,
    onSelect: (id: string) => setSelected((s) => (s === id ? null : id)),
  };
  const target = focus[player.step];
  const view =
    narrow && target ? lerpRect(focus[player.step - 1] ?? target, target, easeInOutCubic(player.progress)) : undefined;
  const hasFrames = Object.keys(frames).length > 0;


  const terminalIds = [...new Set(states.flatMap((s) => terminals(s).map((x) => x.id)))];
  const terminalTabs: Tab[] = terminalIds.map((tid) => {
    const term = terms.find((x) => x.id === tid);
    const title = term?.title ?? states.flatMap((s) => terminals(s)).find((x) => x.id === tid)?.title ?? '';
    return { id: tid, label: `${ui.terminal} ${title}`, empty: !term, node: term ? <TerminalPaneli term={term} ui={ui} /> : <p className="bos">{ui.notYet}</p> };
  });
  const wiresharkTab: Tab[] = Object.keys(frames).length > 0 ? [{ id: 'wireshark', label: ui.tabWireshark, empty: !frameRef, node: <WiresharkPaneli frame={frameRef ? frames[frameRef] : undefined} ui={ui} /> }] : [];
  const macTab: Tab[] = hasMacTable
    ? [
        {
          id: 'mac',
          label: ui.macTable,
          empty: rows.length === 0,
          node: (
            <div className="panel">
              <h3>{ui.macTable}</h3>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{ui.port}</th>
                    <th scope="col">{ui.macAddress}</th>
                    <th scope="col">{ui.device}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={3}>{ui.emptyTable}</td>
                    </tr>
                  ) : (
                    rows.map((r) => (
                      <tr key={r.port}>
                        <td>{r.port}</td>
                        <td className="mono">{r.mac}</td>
                        <td>{devices[r.device]?.ad ?? r.device}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ),
        },
      ]
    : [];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici dar' : 'oynatici'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <Scene spec={spec} title={sceneTitle} view={view} tagScale={view ? tagScaleFor(view.width) : 1} selection={selection} />
        </div>
      }
      card={card ? <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} /> : <p className="ipucu secim-ipucu">{ui.selectHint}</p>}
      step={current}
      player={player}
      dispatch={dispatch}
      steps={steps}
      heading={extras.heading}
      selectedId={active}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={[...wiresharkTab, ...macTab, ...terminalTabs, ...extraTabs(extras, ui)]}
      ui={ui}
    />
  );
}
