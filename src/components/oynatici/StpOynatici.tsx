import type { Timeline } from '@root101/cekirdek';
import { useMemo, useRef, useState } from 'react';
import { frameView } from '@/lib/cerceve.ts';
import { renderText } from '@/lib/deney.ts';
import {
  COST,
  experiment as buildExperiment,
  HOST_IP,
  HOST_SWITCH,
  HOSTS,
  lesson,
  linkEnds,
  LINKS,
  MAC,
  portOn,
  PRIORITIES,
  showSpanningTree,
  SPEEDS,
  STP_LESSON,
  STP_NARROW,
  STP_WIDE,
  SWITCHES,
  SYS_ID_EXT,
  waveAt,
  type HostId,
  type LinkId,
  type StpParams,
  type StpPlan,
  type SwitchId,
} from '@/lib/stp.ts';
import { clockOf } from '@/lib/csma.ts';
import { stpLabTexts } from '@/i18n/stp-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import StpSahnesi, { packetLabel, STP_PARTS } from '../sahneler/StpSahnesi.tsx';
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
  // Cihazların ve kabloların adı ve görevi: s1, s1-s2, a gibi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: StpParams;
  readonly plan: StpPlan;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Adım metinlerinde cihazların adı; dilden bağımsızdır.
const NAMES: Readonly<Record<string, string>> = { a: 'A', b: 'B', s1: 'S1', s2: 'S2', s3: 'S3', s4: 'S4' };
const speedName = (s: number) => (s >= 1000 ? `${s / 1000} Gb/s` : `${s} Mb/s`);

// Spanning Tree konusunun oynatıcısı. Kişi switch önceliklerini, kablo hızlarını değiştirir, bir kabloyu koparır ya da
// STP'yi kapatır; benzetim BPDU turlarını, port rollerini ve A'nın yayınını yeniden üretir.
export default function StpOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = stpLabTexts[lang];
  const [lessonPlan] = useState(() => lesson().plan);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? STP_LESSON;
  const plan = experiment?.plan ?? lessonPlan;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const { wave } = waveAt(now);
  const current = plan.hops.filter((h) => h.at === wave);
  const frames = useMemo(() => Object.fromEntries(Object.entries(plan.frames).map(([ref, f]) => [ref, frameView(f, lang)])), [plan, lang]);
  const tree = plan.tree;

  const start = (next: StpParams) => {
    const n = count + 1;
    const built = buildExperiment(next, `deney${n}-`);
    setCount(n);
    setExperiment({
      params: next,
      plan: built.plan,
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

  const packetIds = plan.hops.map((h) => `paket-${h.index}`);
  const active = selected && ((STP_PARTS as readonly string[]).includes(selected) || current.some((h) => `paket-${h.index}` === selected)) ? selected : null;
  const selectedHop = current.find((h) => `paket-${h.index}` === active);
  // Ekran okuyucu adı sahnede görünen yazıyla başlar: S1, A gibi. Kabloların adı kartınkiyle aynıdır.
  const names: Record<string, string> = Object.fromEntries(STP_PARTS.map((id) => [id, NAMES[id] ? `${NAMES[id]}, ${parts[id]?.ad ?? id}` : (parts[id]?.ad ?? id)]));
  for (const h of current) names[`paket-${h.index}`] = fill(strings.controls.packetName, { label: packetLabel(h), from: NAMES[h.from] ?? h.from, to: NAMES[h.to] ?? h.to });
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
  const controls = (() => {
    const c = strings.controls;
    if (active && (SWITCHES as readonly string[]).includes(active)) {
      const s = active as SwitchId;
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.priority,
            PRIORITIES.map((pr) => ({ key: `${pr}`, text: `${pr}`, on: params.priority[s] === pr, run: () => start({ ...params, priority: { ...params.priority, [s]: pr } }) })),
          )}
          {group(c.stp, [
            { key: 'acik', text: c.on, on: params.stp, run: () => start({ ...params, stp: true }) },
            { key: 'kapali', text: c.off, on: !params.stp, run: () => start({ ...params, stp: false }) },
          ])}
        </div>
      );
    }
    if (active && (LINKS as readonly string[]).includes(active)) {
      const l = active as LinkId;
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.speed,
            SPEEDS.map((sp) => ({ key: `${sp}`, text: fill(c.speedOption, { speed: speedName(sp), cost: COST[sp] }), on: params.speed[l] === sp, run: () => start({ ...params, speed: { ...params.speed, [l]: sp } }) })),
          )}
          {group(c.cable, [
            { key: 'bagli', text: c.connected, on: params.broken !== l, run: () => start({ ...params, broken: params.broken === l ? null : params.broken }) },
            { key: 'kopuk', text: c.broken, on: params.broken === l, run: () => start({ ...params, broken: l }) },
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
    const c = strings.controls;
    if (selectedHop) return { kind: 'packet', title: c.packet, layers: frames[selectedHop.frame]?.layers.map((l) => l.title) ?? [] };
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if ((SWITCHES as readonly string[]).includes(active)) {
      const s = active as SwitchId;
      const b = tree.beliefs[s];
      const prio = params.priority[s] + SYS_ID_EXT;
      const extra = !params.stp
        ? fill(c.switchOff, { prio })
        : b.rootPort
          ? fill(c.switchOther, { prio, root: NAMES[b.root] ?? b.root, port: b.rootPort.name, cost: b.cost })
          : fill(c.switchRoot, { prio });
      return { ...base, mac: MAC[s], extra };
    }
    if ((LINKS as readonly string[]).includes(active)) {
      const l = active as LinkId;
      const [a, b] = linkEnds(l);
      const head = fill(c.linkExtra, { a: NAMES[a] ?? a, pa: portOn(a, l).name, b: NAMES[b] ?? b, pb: portOn(b, l).name, speed: speedName(params.speed[l]), cost: COST[params.speed[l]] });
      const roleName = (s: SwitchId) => c.roles[tree.roles[s][portOn(s, l).n] ?? 'disabled'];
      const tail = params.broken === l ? c.linkBroken : params.stp ? fill(c.linkRoles, { a: NAMES[a] ?? a, ra: roleName(a), b: NAMES[b] ?? b, rb: roleName(b) }) : '';
      return { ...base, extra: `${head} ${tail}`.trim() };
    }
    if ((HOSTS as readonly string[]).includes(active)) {
      const h = active as HostId;
      const sw = HOST_SWITCH[h];
      return { ...base, ip: HOST_IP[h], mac: MAC[h], extra: fill(c.hostExtra, { sw: NAMES[sw] ?? sw, port: portOn(sw, h === 'a' ? 'kablo-a' : 'kablo-b').name, ip: HOST_IP[h] }) };
    }
    return base;
  })();

  // Wireshark'ta seçilen paket, yoksa bu dalganın ilk çerçevesi gösterilir.
  const shownHop = selectedHop ?? current[0];
  const shownFrame = shownHop ? frames[shownHop.frame] : undefined;
  // Terminal seçili switch'in, seçim yoksa S4'ün çıktısını gösterir; S4'te root port da bloklu port da vardır.
  const termSwitch: SwitchId = active && (SWITCHES as readonly string[]).includes(active) ? (active as SwitchId) : 's4';
  const tabs: Tab[] = [
    { id: 'wireshark', label: ui.tabWireshark, empty: !shownFrame, node: <WiresharkPaneli frame={shownFrame} ui={ui} /> },
    {
      id: 'terminal',
      label: ui.terminal,
      node: <TerminalPaneli term={{ id: 'terminal', title: NAMES[termSwitch] ?? termSwitch, lines: showSpanningTree(params, tree, termSwitch), highlight: -1 }} ui={ui} />,
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici stp dar' : 'oynatici stp'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <StpSahnesi plan={plan} now={now} selection={selection} title={sceneTitle} layout={narrow ? STP_NARROW : STP_WIDE} labels={strings.scene} />
        </div>
      }
      card={card ? <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} controls={controls} /> : <p className="ipucu secim-ipucu">{strings.hint}</p>}
      notice={notice}
      step={steps[player.step]}
      player={player}
      dispatch={dispatch}
      steps={steps}
      heading={extras.heading}
      selectedId={active && !packetIds.includes(active) ? active : null}
      // Her deney yeni bir anahtar verir; telefonda adım sayısı değişse de ayarların kartı açık kalır.
      selectKey={count}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
