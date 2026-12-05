import type { Timeline } from '@root101/cekirdek';
import { useMemo, useRef, useState } from 'react';
import { frameView } from '@/lib/cerceve.ts';
import { renderText } from '@/lib/deney.ts';
import {
  ACCESS_PORT,
  ACCESS_VLANS,
  ALLOWED,
  allowedOf,
  experiment as buildExperiment,
  gatewayOf,
  HOST_SWITCH,
  HOSTS,
  hostIp,
  lesson,
  MAC,
  NATIVE_VLANS,
  sameAction,
  showSwitch,
  SWITCHES,
  VLAN_LESSON,
  VLAN_NARROW,
  VLAN_WIDE,
  waveAt,
  type HostId,
  type VlanAction,
  type VlanParams,
  type VlanPlan,
} from '@/lib/vlan.ts';
import { clockOf } from '@/lib/csma.ts';
import { vlanLabTexts } from '@/i18n/vlan-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import VlanSahnesi, { packetLabel, VLAN_PARTS } from '../sahneler/VlanSahnesi.tsx';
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
  // Cihazların ve trunk'ların adı ve görevi: a, sw1, trunk gibi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: VlanParams;
  readonly action: VlanAction;
  readonly plan: VlanPlan;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Adım metinlerinde cihazların adı; dilden bağımsızdır.
const NAMES: Readonly<Record<string, string>> = { a: 'A', b: 'B', c: 'C', d: 'D', sw1: 'SW1', sw2: 'SW2', router: 'Router' };

// VLAN ve trunk konusunun oynatıcısı. Kişi portların VLAN'ını, trunk'ın izinli ve native VLAN'larını değiştirir,
// bir bilgisayardan yayın ya da ping gönderir; benzetim çerçevenin yolunu yeniden üretir.
export default function VlanOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = vlanLabTexts[lang];
  const [lessonPlan] = useState(() => lesson().plan);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? VLAN_LESSON;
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

  const start = (nextParams: VlanParams, action: VlanAction) => {
    const n = count + 1;
    const built = buildExperiment(nextParams, action, `deney${n}-`);
    setCount(n);
    setExperiment({
      params: nextParams,
      action,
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
  // Ayar değişince son işlem yeni ayarla yeniden oynar; derste işlem seçilmediyse seçili bilgisayar yayın gönderir.
  const actionFor = (host?: HostId): VlanAction => experiment?.action ?? { kind: 'broadcast', from: host ?? 'a' };

  const packetIds = plan.hops.map((h) => `paket-${h.index}`);
  const active = selected && ((VLAN_PARTS as readonly string[]).includes(selected) || current.some((h) => `paket-${h.index}` === selected)) ? selected : null;
  const selectedHop = current.find((h) => `paket-${h.index}` === active);
  // Ekran okuyucu adı sahnede görünen yazıyla başlar: A, SW1 gibi. Router'ın ve trunk'ların adı kartınkiyle aynıdır.
  const names: Record<string, string> = Object.fromEntries(VLAN_PARTS.map((id) => [id, id === 'router' || id.startsWith('trunk') ? (parts[id]?.ad ?? id) : `${NAMES[id] ?? id}, ${parts[id]?.ad ?? id}`]));
  for (const h of current) {
    const label = packetLabel(h, plan.frames);
    names[`paket-${h.index}`] = h.tag === null ? fill(strings.controls.packetName, { label }) : fill(strings.controls.packetNameTagged, { label, tag: h.tag });
  }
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
    if (active && (HOSTS as readonly string[]).includes(active)) {
      const h = active as HostId;
      const action = experiment?.action;
      const sends: { key: string; text: string; on: boolean; next: VlanAction }[] = [
        { key: 'yayin', text: c.broadcast, on: !!action && sameAction(action, { kind: 'broadcast', from: h }), next: { kind: 'broadcast', from: h } },
        ...HOSTS.filter((x) => x !== h).map((to) => {
          const next: VlanAction = { kind: 'ping', from: h, to };
          return { key: `ping-${to}`, text: fill(c.ping, { to: NAMES[to] ?? to }), on: !!action && sameAction(action, next), next };
        }),
      ];
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.port,
            ACCESS_VLANS.map((vl) => ({ key: `${vl}`, text: fill(c.vlan, { v: vl }), on: params.access[h] === vl, run: () => start({ ...params, access: { ...params.access, [h]: vl } }, actionFor(h)) })),
          )}
          {group(
            c.send,
            sends.map((s) => ({ key: s.key, text: s.text, on: s.on, run: () => start(params, s.next) })),
          )}
        </div>
      );
    }
    if (active === 'trunk') {
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.allowed,
            ALLOWED.map((a) => ({ key: a, text: a === '10,20' ? c.both : fill(c.only, { v: a }), on: params.allowed === a, run: () => start({ ...params, allowed: a }, actionFor()) })),
          )}
          {SWITCHES.map((s) => (
            <div key={s}>
              {group(
                fill(c.native, { sw: NAMES[s] ?? s }),
                NATIVE_VLANS.map((n) => ({ key: `${n}`, text: fill(c.vlan, { v: n }), on: params.native[s] === n, run: () => start({ ...params, native: { ...params.native, [s]: n } }, actionFor()) })),
              )}
            </div>
          ))}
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
    if (selectedHop) return { kind: 'packet', title: strings.controls.packet, layers: frames[selectedHop.frame]?.layers.map((l) => l.title) ?? [] };
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if ((HOSTS as readonly string[]).includes(active)) {
      const h = active as HostId;
      const vlan = params.access[h];
      return { ...base, ip: hostIp(h, vlan), mac: MAC[h], extra: fill(strings.controls.hostExtra, { sw: NAMES[HOST_SWITCH[h]] ?? '', port: ACCESS_PORT[h], vlan, gw: gatewayOf(vlan) }) };
    }
    if (active === 'trunk') return { ...base, extra: fill(strings.controls.trunkExtra, { vlans: allowedOf(params, 'trunk').join(', '), a: params.native.sw1, b: params.native.sw2 }) };
    if (active === 'trunk-router') return { ...base, extra: strings.controls.routerTrunkExtra };
    if (active === 'router') return { ...base, mac: MAC.router };
    return base;
  })();

  // Wireshark'ta seçilen paket, yoksa bu dalganın trunk'taki etiketli çerçevesi gösterilir.
  const shownHop = selectedHop ?? current.find((h) => h.tag !== null && h.outcome !== 'blocked') ?? current[0];
  const shownFrame = shownHop ? frames[shownHop.frame] : undefined;
  const terminalTabs: Tab[] = SWITCHES.map((s) => ({
    id: `terminal-${s}`,
    label: `${ui.terminal} ${NAMES[s]}`,
    node: <TerminalPaneli term={{ id: `terminal-${s}`, title: NAMES[s] ?? s, lines: showSwitch(params, s), highlight: -1 }} ui={ui} />,
  }));
  const tabs: Tab[] = [{ id: 'wireshark', label: ui.tabWireshark, empty: !shownFrame, node: <WiresharkPaneli frame={shownFrame} ui={ui} /> }, ...terminalTabs, ...extraTabs(extras, ui)];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici vlan dar' : 'oynatici vlan'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <VlanSahnesi plan={plan} now={now} selection={selection} title={sceneTitle} layout={narrow ? VLAN_NARROW : VLAN_WIDE} />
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
      // Her deney yeni bir anahtar verir; telefonda adım sayısı kısalıp adım değişse de ayarların kartı açık kalır.
      selectKey={count}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
