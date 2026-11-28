import { easeInOutCubic, type Timeline } from '@root101/cekirdek';
import { isSelectable, Scene, type SceneSpec } from '@root101/cizim';
import { useMemo, useRef, useState } from 'react';
import { currentFrameRef, frameToScene, macRows, terminals } from '@/lib/ag.ts';
import { lerpRect, stepFocusRects, tagScaleFor } from '@/lib/odak.ts';
import type { FrameView } from '@/lib/cerceve.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Kontroller, { type StepText } from './Kontroller.tsx';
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
}

// Masa sahnesi olan ağ konularının oynatıcısı.
export default function AdimOynatici({ scene, timeline, steps, ui, sceneTitle, frames = {}, devices = {}, details = {}, frameNames = {} }: Props) {
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline);
  const focus = useMemo(() => stepFocusRects(scene, timeline), [scene, timeline]);
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);

  const spec = frameToScene(scene, frame);
  const rows = macRows(frame);
  const terms = terminals(frame);
  const hasMacTable = useMemo(() => states.some((s) => macRows(s).length > 0), [states]);
  const current = steps[player.step];
  const frameRef = currentFrameRef(frame);
  const packetFrame = (id: string) => {
    const ref = frame[id]?.frame;
    return typeof ref === 'string' ? ref : undefined;
  };
  const deviceName = (id: string) => devices[id]?.ad ?? id;
  const names: Record<string, string> = {};
  for (const d of scene.devices) if (devices[d.id]) names[d.id] = deviceName(d.id);
  for (const c of scene.cables) names[c.id] = fill(ui.cableName, { from: deviceName(c.from) });
  for (const p of spec.packets) {
    const ref = packetFrame(p.id);
    names[p.id] = (ref && frameNames[ref]) || ui.packetName;
  }
  // Seçilen paket bu adımda kaybolduysa seçim de görünmez olur.
  const active = selected && isSelectable(spec, selected) && names[selected] ? selected : null;
  const card = ((): CardContent | null => {
    if (!active) return null;
    const device = scene.devices.find((d) => d.id === active);
    if (device) {
      const info = details[active];
      const extra = device.kind === 'switch' ? fill(ui.macCount, { n: rows.length }) : undefined;
      return {
        kind: 'device',
        title: deviceName(active),
        text: devices[active]?.rol ?? '',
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

  return (
    <section ref={rootRef} className={narrow ? 'oynatici dar' : 'oynatici'} tabIndex={0} onKeyDown={onKeyDown} aria-label={sceneTitle}>
      <div className="sahne">
        <Scene spec={spec} title={sceneTitle} view={view} tagScale={view ? tagScaleFor(view.width) : 1} selection={selection} />
      </div>
      {card ? (
        <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} />
      ) : (
        <p className="ipucu secim-ipucu">{ui.selectHint}</p>
      )}

      <div className="aciklama" aria-live="polite">
        <h2>{current?.baslik}</h2>
        <p>{current?.metin}</p>
      </div>

      <Kontroller player={player} dispatch={dispatch} steps={steps} ui={ui} />

      <div className="paneller">
        {hasMacTable && (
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
                      <td>{r.device}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        {terms.map((t) => (
          <TerminalPaneli key={t.id} term={t} ui={ui} />
        ))}
        {hasFrames && <WiresharkPaneli frame={frameRef ? frames[frameRef] : undefined} ui={ui} />}
      </div>
      <p className="ipucu klavye">{ui.keyboardHint}</p>
    </section>
  );
}
