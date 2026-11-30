import { easeInOutCubic, type Timeline } from '@root101/cekirdek';
import { isSelectable, Scene, type SceneSpec } from '@root101/cizim';
import { useMemo, useRef, useState } from 'react';
import { currentFrameRef, frameToScene, macRows, terminals, translateLabels } from '@/lib/ag.ts';
import { lerpRect, stepFocusRects, tagScaleFor } from '@/lib/odak.ts';
import { frameView, type FrameView } from '@/lib/cerceve.ts';
import { arpRows, labOptions, renderPart, renderText, runLab, type LabAction, type LabConfig, type PingPair } from '@/lib/deney.ts';
import { labTexts } from '@/i18n/deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import DeneyPaneli from './DeneyPaneli.tsx';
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
  // Varsa sahne bir deney masasıdır; kullanıcı parçaları seçip değiştirir.
  readonly lab?: LabConfig;
  // Çözümlü soru, sorular ve konu hakkında; sekme olarak görünür.
  readonly extras: TopicExtras;
}

// Kullanıcının dersten dallandırdığı deney: dersin dallanılan adıma kadarki adımları ve ardından üretilen adımlar.
interface Branch {
  readonly timeline: Timeline;
  readonly texts: readonly StepText[];
  readonly frames: Readonly<Record<string, FrameView>>;
  readonly frameNames: Readonly<Record<string, string>>;
  // Dersin hangi adımında dallanıldı; derse dönünce oraya gidilir.
  readonly from: number;
  readonly count: number;
}

// Masa sahnesi olan ağ konularının oynatıcısı.
export default function AdimOynatici({ scene, timeline: lesson, steps: lessonSteps, ui, sceneTitle, frames: lessonFrames = {}, devices = {}, details = {}, frameNames: lessonFrameNames = {}, labels: topicLabels = {}, lab, extras }: Props) {
  const [branch, setBranch] = useState<Branch | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [together, setTogether] = useState(false);
  const [queue, setQueue] = useState<readonly PingPair[]>([]);
  const timeline = branch?.timeline ?? lesson;
  const steps = branch?.texts ?? lessonSteps;
  const frames = branch ? { ...lessonFrames, ...branch.frames } : lessonFrames;
  const frameNames = branch ? { ...lessonFrameNames, ...branch.frameNames } : lessonFrameNames;
  const strings = labTexts[ui.lang === 'en' ? 'en' : 'tr'];
  const labels = lab ? { ...strings.labels, ...topicLabels } : topicLabels;

  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const focus = useMemo(() => stepFocusRects(scene, timeline), [scene, timeline]);
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState(-1);

  const spec = translateLabels(frameToScene(scene, frame), labels);
  const rows = macRows(frame);
  const terms = terminals(frame);
  const hasMacTable = useMemo(() => !!lab || states.some((s) => macRows(s).length > 0), [lab, states]);
  const arps = arpRows(frame);
  const current = steps[player.step];
  const frameRef = currentFrameRef(frame);
  const packetFrame = (id: string) => {
    const ref = frame[id]?.frame;
    return typeof ref === 'string' ? ref : undefined;
  };
  // Switch kasası o adımda hub olarak çiziliyorsa adı ve rolü dil dosyasındaki hub kaydından gelir.
  const deviceTexts = lab && !devices.hub ? { ...devices, hub: strings.hub } : devices;
  const textId = (id: string) => (spec.devices.find((d) => d.id === id)?.model === 'hub' && deviceTexts.hub ? 'hub' : id);
  const deviceName = (id: string) => deviceTexts[textId(id)]?.ad ?? id;
  const names: Record<string, string> = {};
  for (const d of scene.devices) if (devices[d.id]) names[d.id] = deviceName(d.id);
  for (const c of scene.cables) names[c.id] = fill(ui.cableName, { from: deviceName(c.from) });
  for (const p of spec.packets) {
    const ref = packetFrame(p.id);
    // Çerçevesi olmayan paket, örneğin çakışmadaki bozuk sinyal, üstündeki yazıyla adlandırılır; ekran okuyucu da aynısını okur.
    names[p.id] = (ref && frameNames[ref]) || p.label || ui.packetName;
  }
  // Kullanıcı bir işlem seçince deney o adımdan dallanır; sonraki adımlar simülatörden gelir ve hemen oynar.
  const hostNames = Object.fromEntries(Object.keys(devices).map((id) => [id, devices[id]?.ad ?? id]));
  const run = (action: LabAction) => {
    const base = states[player.step];
    if (!lab || !base) return;
    const count = (branch?.count ?? 0) + 1;
    const result = runLab(lab, base, action, `deney${count}`);
    const texts = result.steps.map((s, i) => {
      const t = result.texts[i];
      return { id: s.id, ...(t ? renderText(t, strings.steps, hostNames, strings.and) : { baslik: '', metin: '' }) };
    });
    const views = Object.fromEntries(Object.entries(result.frames).map(([ref, f]) => [ref, frameView(f, ui.lang === 'en' ? 'en' : 'tr')]));
    const names = Object.fromEntries(Object.entries(result.frameNames).map(([ref, part]) => [ref, renderPart(part, strings.steps, hostNames, strings.and)]));
    setBranch({
      timeline: { initial: timeline.initial, steps: [...timeline.steps.slice(0, player.step + 1), ...result.steps] },
      texts: [...steps.slice(0, player.step + 1), ...texts],
      frames: { ...(branch?.frames ?? {}), ...views },
      frameNames: { ...(branch?.frameNames ?? {}), ...names },
      from: branch ? branch.from : player.step,
      count,
    });
    setResume({ step: player.step + 1, play: true });
    setTogether(false);
    setQueue([]);
  };
  const backToLesson = () => {
    if (!branch) return;
    setResume({ step: Math.min(branch.from, lesson.steps.length - 1), play: false });
    setBranch(null);
  };

  // Seçilen paket bu adımda kaybolduysa seçim de görünmez olur.
  const active = selected && isSelectable(spec, selected) && names[selected] ? selected : null;
  const card = ((): CardContent | null => {
    if (!active) return null;
    const device = scene.devices.find((d) => d.id === active);
    if (device) {
      const info = details[active];
      const labHost = lab?.hosts.find((h) => h.id === active);
      const unplugged = labHost && lab && !labOptions(lab, frame).plugged(labHost.id);
      const extra =
        device.kind === 'switch' && textId(active) !== 'hub'
          ? fill(ui.macCount, { n: rows.length })
          : labHost
            ? [fill(ui.arpCount, { n: arps.filter((r) => r.device === labHost.id).length }), unplugged ? ui.labUnpluggedNote : ''].filter(Boolean).join(' ')
            : undefined;
      return {
        kind: 'device',
        title: deviceName(active),
        text: deviceTexts[textId(active)]?.rol ?? '',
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
    // Telefonda kart yalnızca seçimin yapıldığı adımda görünür. Adım değiştikten sonra aynı parçaya dokunmak
    // seçimi kaldırmaz, kartı yeniden açar; ikinci dokunuş gerekmez.
    onSelect: (id: string) => {
      const reopen = narrow && selectedStep !== player.step;
      // Bir parçayı incelemek ya da değiştirmek için seçen kişi için oynatma durur; kart adım değişince kapanmaz.
      dispatch({ type: 'pause' });
      setSelectedStep(player.step);
      setSelected((s) => (s === id && !reopen ? null : id));
    },
  };
  const target = focus[player.step];
  const view =
    narrow && target ? lerpRect(focus[player.step - 1] ?? target, target, easeInOutCubic(player.progress)) : undefined;
  const hasFrames = Object.keys(frames).length > 0;


  const terminalIds = [...new Set(states.flatMap((s) => terminals(s).map((x) => x.id)))];
  const terminalTabs: Tab[] = terminalIds.map((tid) => {
    const term = terms.find((x) => x.id === tid);
    const raw = term?.title ?? states.flatMap((s) => terminals(s)).find((x) => x.id === tid)?.title ?? '';
    // Deneyin açtığı terminallerin başlığı cihaz kimliğidir; sekmede cihazın adı görünür.
    const title = devices[raw]?.ad ?? raw;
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
  const arpTab: Tab[] =
    lab || states.some((s) => arpRows(s).length > 0)
      ? [
          {
            id: 'arp',
            label: ui.arpTable,
            empty: arps.length === 0,
            node: (
              <div className="panel">
                <h3>{ui.arpTable}</h3>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{ui.device}</th>
                      <th scope="col">{ui.ipAddress}</th>
                      <th scope="col">{ui.macAddress}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {arps.length === 0 ? (
                      <tr>
                        <td colSpan={3}>{ui.emptyTable}</td>
                      </tr>
                    ) : (
                      arps.map((r) => (
                        <tr key={`${r.device}-${r.ip}`}>
                          <td>{devices[r.device]?.ad ?? r.device}</td>
                          <td className="mono">{r.ip}</td>
                          <td className="mono">{r.mac}</td>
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
  // Deney düğmeleri, dallanılacak adımın bitmiş haline göre gösterilir.
  const endState = states[player.step];
  const controls =
    lab && active && endState ? (
      <DeneyPaneli
        lab={lab}
        target={active}
        state={endState}
        name={(id) => hostNames[id] ?? id}
        ui={ui}
        together={together}
        onTogether={(on) => {
          setTogether(on);
          if (!on) setQueue([]);
        }}
        queue={queue}
        onQueue={setQueue}
        onAction={run}
      />
    ) : null;
  const notice = branch ? (
    <p className="deney-notu">
      <span>{ui.labRunning}</span>
      <button type="button" className="deney-dugme" onClick={backToLesson}>
        {ui.labBack}
      </button>
    </p>
  ) : null;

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
      card={card ? <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} controls={controls} /> : <p className="ipucu secim-ipucu">{lab ? ui.labHint : ui.selectHint}</p>}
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
      tabs={[...wiresharkTab, ...macTab, ...arpTab, ...terminalTabs, ...extraTabs(extras, ui)]}
      ui={ui}
    />
  );
}
