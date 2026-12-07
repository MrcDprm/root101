import type { Timeline } from '@root101/cekirdek';
import { useMemo, useRef, useState } from 'react';
import { frameView } from '@/lib/cerceve.ts';
import { renderText } from '@/lib/deney.ts';
import {
  CLIENT_IP,
  clientLines,
  COKLAMA_DEFAULT,
  COKLAMA_NARROW,
  COKLAMA_WIDE,
  experiment as buildExperiment,
  hopsAt,
  lesson,
  PORTS,
  PROTOS,
  RANGE_PORTS,
  RANGES,
  sameParams,
  SERVER_IP,
  SERVICE,
  SERVICES,
  socketsAt,
  ssLines,
  type ClientId,
  type CoklamaParams,
  type CoklamaRun,
  type ServiceId,
} from '@/lib/coklama.ts';
import { clockOf } from '@/lib/csma.ts';
import { coklamaLabTexts } from '@/i18n/coklama-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import CoklamaSahnesi, { COKLAMA_PARTS, sockLabel } from '../sahneler/CoklamaSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';
import WiresharkPaneli from './WiresharkPaneli.tsx';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: istemciler, katmanlar ve servisler.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: CoklamaParams;
  readonly run: CoklamaRun;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

const isService = (id: string | null): id is ServiceId => id !== null && (SERVICES as readonly string[]).includes(id);
const isClient = (id: string | null): id is ClientId => id === 'a' || id === 'b';

// Port ve çoğullama konusunun oynatıcısı. Kişi A'nın protokolünü, hedef portunu ve geçici port aralığını, ikinci
// bağlantının kaynağını ve servislerin çalışıp çalışmadığını seçer; benzetim segmentleri, soketleri ve metinleri
// yeniden üretir.
export default function CoklamaOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = coklamaLabTexts[lang];
  const [lessonRun] = useState(() => lesson().run);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? COKLAMA_DEFAULT;
  const run = experiment?.run ?? lessonRun;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const moving = hopsAt(run, now);
  const sockets = socketsAt(run, now);
  const frames = useMemo(() => Object.fromEntries(Object.entries(run.frames).map(([ref, f]) => [ref, frameView(f, lang)])), [run, lang]);
  const names = strings.names as Readonly<Record<string, string>>;
  const c = strings.controls;

  const start = (next: CoklamaParams) => {
    // Zaten seçili olan ayara basmak bir şey değiştirmez; deney yeniden kurulmaz, oynatma da durmaz.
    if (sameParams(next, params)) return;
    const n = count + 1;
    const built = buildExperiment(next, `deney${n}-`);
    setCount(n);
    setExperiment({
      params: next,
      run: built.run,
      timeline: built.timeline,
      steps: built.timeline.steps.map((s, i) => {
        const t = built.texts[i];
        return { id: s.id, ...(t ? renderText(t, strings.steps, names, strings.and) : { baslik: '', metin: '' }) };
      }),
    });
    // Kişi birkaç ayarı art arda değiştirebilsin diye oynatma durur; bulunduğu adımda, adım yoksa son adımda kalır.
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(player.step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const sockIds = sockets.map((s) => `soket-${s.id}`);
  const active =
    selected && ((COKLAMA_PARTS as readonly string[]).includes(selected) || sockIds.includes(selected) || moving.some((h) => `paket-${h.index}` === selected))
      ? selected
      : null;
  const selectedHop = moving.find((h) => `paket-${h.index}` === active);
  const shownHop = selectedHop ?? moving[0];

  const partNames: Record<string, string> = Object.fromEntries(COKLAMA_PARTS.map((id) => [id, parts[id]?.ad ?? id]));
  // Soketin adı sahnedeki etiketini de içerir; ekran okuyucu görünen yazıyı adında bulur.
  for (const s of sockets) partNames[`soket-${s.id}`] = fill(c.socket, { service: s.service, state: sockLabel(s, strings.scene.short) });
  for (const h of moving) partNames[`paket-${h.index}`] = fill(c.packetName, { label: h.hop.label, client: strings.scene.names[h.hop.client] });
  const selection = {
    selected: active,
    names: partNames,
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const group = (label: string, options: readonly { key: string; text: string; on: boolean; run: () => void }[]) => (
    <>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.on} className="deney-dugme" onClick={o.run}>
            {o.text}
          </button>
        ))}
      </div>
    </>
  );
  const controls = (() => {
    if (active === 'a')
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.proto,
            PROTOS.map((x) => ({ key: x, text: x.toUpperCase(), on: params.proto === x, run: () => start({ ...params, proto: x }) })),
          )}
          {group(
            c.port,
            PORTS.map((x) => ({ key: String(x), text: String(x), on: params.port === x, run: () => start({ ...params, port: x }) })),
          )}
          {group(
            c.range,
            RANGES.map((x) => ({ key: x, text: x === 'genis' ? c.rangeWide : c.rangeOne, on: params.range === x, run: () => start({ ...params, range: x }) })),
          )}
        </div>
      );
    if (active === 'b')
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(c.second, [
            { key: 'baska', text: c.secondB, on: params.second === 'baska', run: () => start({ ...params, second: 'baska' }) },
            { key: 'ayni', text: c.secondA, on: params.second === 'ayni', run: () => start({ ...params, second: 'ayni' }) },
          ])}
        </div>
      );
    if (isService(active)) {
      const s = active;
      const off = params.stopped.includes(s);
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(c.service, [
            { key: 'acik', text: c.running, on: !off, run: () => start({ ...params, stopped: params.stopped.filter((x) => x !== s) }) },
            { key: 'kapali', text: c.stopped, on: off, run: () => start({ ...params, stopped: [...params.stopped, s] }) },
          ])}
        </div>
      );
    }
    return undefined;
  })();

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
    if (selectedHop) return { kind: 'packet', title: c.packet, layers: frames[selectedHop.hop.frame]?.layers.map((l) => l.title) ?? [] };
    if (active.startsWith('soket-')) {
      const s = sockets.find((x) => `soket-${x.id}` === active);
      if (!s) return null;
      const proto = s.proto.toUpperCase();
      const ends = s.peer ? { local: `${SERVER_IP}:${s.port}`, peer: `${CLIENT_IP[s.peer.client]}:${s.peer.port}` } : null;
      const text = ends ? fill(s.state === 'SYN-RECV' ? c.sockSynRecv : c.sockEstab, ends) : fill(s.state === 'LISTEN' ? c.sockListen : c.sockUnconn, { proto, port: s.port });
      // SYN-RECV kaydının sahibi süreç yoktur; kart bunu metninde söyler.
      const owner = s.pid !== null && s.fd !== null ? fill(c.sockOwner, { service: s.service, pid: s.pid, fd: s.fd }) : undefined;
      return { kind: 'device', title: fill(c.socket, { service: s.service, state: sockLabel(s, strings.scene.short) }), text, ...(owner ? { extra: owner } : {}) };
    }
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if (isClient(active)) {
      const [lo, hi] = active === 'a' ? RANGE_PORTS[params.range] : RANGE_PORTS.genis;
      return { ...base, extra: fill(c.clientAddr, { ip: CLIENT_IP[active], lo, hi }) };
    }
    if (isService(active)) {
      const d = SERVICE[active];
      const vars = { proto: d.proto.toUpperCase(), port: d.port, pid: d.pid };
      return { ...base, extra: fill(params.stopped.includes(active) ? c.serviceOff : c.serviceOn, vars) };
    }
    return base;
  })();

  const shownFrame = shownHop ? frames[shownHop.hop.frame] : undefined;
  // Terminal, seçili istemcinin nc ya da dig çıktısını, istemci seçili değilse sunucudaki soketleri gösterir.
  const termClient: ClientId | null = isClient(active) ? active : null;
  const termTitle = termClient ? strings.scene.names[termClient] : fill(strings.scene.server, { ip: SERVER_IP });
  const termLines = termClient ? clientLines(run, now, termClient) : ssLines(sockets);
  const tabs: Tab[] = [
    { id: 'wireshark', label: ui.tabWireshark, empty: !shownFrame, node: <WiresharkPaneli frame={shownFrame} ui={ui} /> },
    {
      id: 'terminal',
      label: ui.terminal,
      node: <TerminalPaneli term={{ id: 'terminal', title: termTitle, lines: termLines, highlight: -1 }} ui={ui} />,
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici coklama dar' : 'oynatici coklama'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <CoklamaSahnesi run={run} now={now} selection={selection} title={sceneTitle} layout={narrow ? COKLAMA_NARROW : COKLAMA_WIDE} labels={strings.scene} />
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
      // Her deney yeni bir anahtar verir; telefonda adım sayısı değişse de ayarların kartı açık kalır.
      selectKey={count}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
