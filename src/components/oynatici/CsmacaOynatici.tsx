import type { Timeline } from '@root101/cekirdek';
import { useMemo, useRef, useState } from 'react';
import { frameView } from '@/lib/cerceve.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  CA_LESSON,
  CA_NARROW,
  CA_WIDE,
  counterAt,
  experiment as buildExperiment,
  frameOf,
  IP,
  lesson,
  MAC,
  PICKS,
  stateAt,
  STATIONS,
  windowOf,
  type CaParams,
  type CaRun,
  type Station,
} from '@/lib/csmaca.ts';
import { renderText } from '@/lib/deney.ts';
import { csmacaLabTexts } from '@/i18n/csmaca-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import CsmacaSahnesi, { CA_PARTS, FRAME_LABEL, frameId, stateText } from '../sahneler/CsmacaSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';
import WiresharkPaneli from './WiresharkPaneli.tsx';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Cihazların adı ve görevi: a, b, c, ap.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: CaParams;
  readonly run: CaRun;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Adım metinlerinde cihazların adı; dilden bağımsızdır.
const NAMES: Readonly<Record<string, string>> = { a: 'A', b: 'B', c: 'C', ap: 'AP' };

// CSMA/CA konusunun oynatıcısı. Kişi RTS/CTS'i açıp kapatır, C'yi A'nın menziline taşır, istasyonların ilk backoff
// sayısını seçer ya da bir istasyonun ilk ACK'ini bozar; benzetim zaman çizelgesini ve adımları yeniden üretir.
export default function CsmacaOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = csmacaLabTexts[lang];
  const [lessonRun] = useState(() => lesson().run);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? CA_LESSON;
  const run = experiment?.run ?? lessonRun;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const layout = narrow ? CA_NARROW : CA_WIDE;
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const frames = useMemo(() => run.txs.map((t) => frameView(frameOf(t), lang)), [run, lang]);

  const start = (next: CaParams) => {
    const n = count + 1;
    const built = buildExperiment(next, `deney${n}-`);
    setCount(n);
    setExperiment({
      params: next,
      run: built.run,
      timeline: built.timeline,
      steps: built.timeline.steps.map((s, i) => {
        const t = built.texts[i];
        return { id: s.id, ...(t ? renderText(t, strings.steps, NAMES, strings.and) : { baslik: '', metin: '' }) };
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

  // Çizelgede görünen çerçeveler seçilebilir; seçilen çerçeve pencereden çıkınca seçim düşer.
  const winFrom = windowOf(layout, now)[0];
  const visible = run.txs.filter((t) => t.end > winFrom && t.start < now);
  const active = selected && ((CA_PARTS as readonly string[]).includes(selected) || visible.some((t) => frameId(t) === selected)) ? selected : null;
  const selectedTx = visible.find((t) => frameId(t) === active);
  // Ekran okuyucu adı sahnede görünen yazıyla başlar: A, AP, RTS gibi.
  const names: Record<string, string> = Object.fromEntries(CA_PARTS.map((id) => [id, `${NAMES[id]}, ${parts[id]?.ad ?? id}`]));
  for (const t of visible)
    names[frameId(t)] = fill(strings.controls.packetName, { label: FRAME_LABEL[t.kind], from: NAMES[t.from] ?? t.from, start: t.start, end: t.end });
  const selection = {
    selected: active,
    names,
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
  const c = strings.controls;
  const rtsGroup = group(c.rts, [
    { key: 'acik', text: c.on, on: params.rts, run: () => start({ ...params, rts: true }) },
    { key: 'kapali', text: c.off, on: !params.rts, run: () => start({ ...params, rts: false }) },
  ]);
  const controls = (() => {
    if (active === 'ap')
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {rtsGroup}
        </div>
      );
    if (!active || !(STATIONS as readonly string[]).includes(active)) return undefined;
    const s = active as Station;
    return (
      <div className="deney" role="group" aria-label={ui.labTry}>
        {group(
          c.pick,
          PICKS.map((k) => ({ key: `${k}`, text: `${k}`, on: params.picks[s] === k, run: () => start({ ...params, picks: { ...params.picks, [s]: k } }) })),
        )}
        {s === 'c' &&
          group(c.position, [
            { key: 'uzak', text: c.far, on: !params.near, run: () => start({ ...params, near: false }) },
            { key: 'yakin', text: c.near, on: params.near, run: () => start({ ...params, near: true }) },
          ])}
        {group(c.ack, [
          { key: 'gelir', text: c.ackOk, on: params.lostAck !== s, run: () => start({ ...params, lostAck: params.lostAck === s ? null : params.lostAck }) },
          { key: 'kaybolur', text: c.ackLost, on: params.lostAck === s, run: () => start({ ...params, lostAck: s }) },
        ])}
        {rtsGroup}
      </div>
    );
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
    if (selectedTx) return { kind: 'packet', title: c.packet, layers: frames[selectedTx.index]?.layers.map((l) => l.title) ?? [] };
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if (active === 'ap') return { ...base, mac: MAC.ap, extra: fill(c.apExtra, { mac: MAC.ap }) };
    const s = active as Station;
    const out = run.outcomes[s];
    const k = counterAt(run, s, now);
    const extra =
      stateAt(run, s, now).state === 'done' && out.delivered !== null
        ? fill(c.stationDone, { mac: MAC[s], ip: IP[s], t: out.delivered, attempt: out.attempts })
        : fill(c.stationExtra, { mac: MAC[s], ip: IP[s], state: stateText(run, s, now, strings.scene), n: k.value, cw: k.cw, attempt: k.attempt });
    return { ...base, ip: IP[s], mac: MAC[s], extra };
  })();

  // Wireshark seçilen çerçeveyi, seçim yoksa saatin gördüğü son çerçeveyi gösterir.
  const shown = selectedTx ?? run.txs.filter((t) => t.start < now).at(-1);
  const shownFrame = shown ? frames[shown.index] : undefined;
  const tabs: Tab[] = [{ id: 'wireshark', label: ui.tabWireshark, empty: !shownFrame, node: <WiresharkPaneli frame={shownFrame} ui={ui} /> }, ...extraTabs(extras, ui)];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici csmaca dar' : 'oynatici csmaca'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <CsmacaSahnesi run={run} now={now} selection={selection} title={sceneTitle} layout={layout} labels={strings.scene} />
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
