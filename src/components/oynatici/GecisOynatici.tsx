import type { Timeline } from '@root101/cekirdek';
import { useMemo, useRef, useState } from 'react';
import { frameView, type FrameSpec } from '@/lib/cerceve.ts';
import { renderText } from '@/lib/deney.ts';
import {
  addr4,
  addr6,
  carries,
  CLIENT4,
  CLIENT6,
  CLIENT_MODES,
  CORE,
  curlLines,
  DNS6,
  experiment as buildExperiment,
  GECIS_LESSON,
  GECIS_NARROW,
  GECIS_WIDE,
  hopPosition,
  lesson,
  linkEnds,
  linkOf,
  LINKS,
  NAT64_IP,
  NODES,
  PATH,
  sameParams,
  SERVER4,
  SERVER6,
  SERVER_MODES,
  stackOf,
  STACKS,
  tunnelLines,
  waveAt,
  type CoreId,
  type GecisParams,
  type GecisPlan,
  type HopLeg,
  type LinkId,
  type NodeId,
} from '@/lib/gecis.ts';
import { clockOf } from '@/lib/csma.ts';
import { gecisLabTexts } from '@/i18n/gecis-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import GecisSahnesi, { GECIS_PARTS } from '../sahneler/GecisSahnesi.tsx';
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
  // Cihazların ve bağlantıların adı ve görevi: istemci, r1-r2 gibi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: GecisParams;
  readonly plan: GecisPlan;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

const isNode = (id: string | null): id is NodeId => id !== null && (NODES as readonly string[]).includes(id);
const isLink = (id: string | null): id is LinkId => id !== null && (LINKS as readonly string[]).includes(id);
const isCore = (id: NodeId): id is CoreId => (CORE as readonly string[]).includes(id);

// IPv6'ya geçiş konusunun oynatıcısı. Kişi ortadaki router'ların bildiği IP sürümünü, sunucunun IPv6 durumunu,
// istemcinin ağını ve büyük paket gönderimini seçer; benzetim DNS sorgusunu, bağlantı denemelerini ve paketin her
// bağlantıdaki kabını yeniden üretir.
export default function GecisOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = gecisLabTexts[lang];
  const [lessonPlan] = useState(() => lesson().plan);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? GECIS_LESSON;
  const plan = experiment?.plan ?? lessonPlan;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const { wave, progress } = waveAt(now);
  const current = plan.hops.filter((h) => h.at === wave);
  const run = plan.run;
  const frames = useMemo(() => Object.fromEntries(Object.entries(plan.run.frames).map(([ref, f]) => [ref, frameView(f, lang)])), [plan, lang]);
  const names = strings.names as Readonly<Record<string, string>>;
  const sceneNames = strings.scene.names as Readonly<Record<NodeId, string>>;

  const start = (next: GecisParams) => {
    // Zaten seçili olan ayara basmak bir şey değiştirmez; deney yeniden kurulmaz, oynatma da durmaz.
    if (sameParams(next, params)) return;
    const n = count + 1;
    const built = buildExperiment(next, `deney${n}-`);
    setCount(n);
    setExperiment({
      params: next,
      plan: built.plan,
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

  const active = selected && ((GECIS_PARTS as readonly string[]).includes(selected) || current.some((h) => `paket-${h.index}` === selected)) ? selected : null;
  const selectedHop = current.find((h) => `paket-${h.index}` === active);
  // Paketin o anda bulunduğu bağlantı; Wireshark ve şerit onun çerçevesini gösterir.
  const shownHop = selectedHop ?? current[0];
  const shownLeg = shownHop ? (shownHop.legs[hopPosition(shownHop, progress).leg] as HopLeg) : undefined;
  // Büyük paket tünel girişinde atıldıysa şerit, tünele girseydi alacağı 1520 baytlık hali gösterir.
  const overShown = !!shownHop && shownHop.kind === 'data' && shownHop.end === 'drop' && progress >= 1 && !!run.oversize;
  const stripFrame: { frame: FrameSpec; over: boolean } | null = overShown
    ? { frame: run.frames[run.oversize as string] as FrameSpec, over: true }
    : shownLeg
      ? { frame: run.frames[shownLeg.frame] as FrameSpec, over: false }
      : null;

  const partNames: Record<string, string> = Object.fromEntries(GECIS_PARTS.map((id) => [id, parts[id]?.ad ?? id]));
  for (const h of current) {
    const leg = h.legs[hopPosition(h, progress).leg] as HopLeg;
    partNames[`paket-${h.index}`] = fill(strings.controls.packetName, { label: h.label, from: sceneNames[leg.from], to: sceneNames[leg.to] });
  }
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
    const c = strings.controls;
    if (!isNode(active)) return undefined;
    const n = active;
    if (isCore(n))
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.stack,
            STACKS.map((s) => ({ key: s, text: c[s], on: params.core[n] === s, run: () => start({ ...params, core: { ...params.core, [n]: s } }) })),
          )}
        </div>
      );
    if (n === 'sunucu') {
      const text = { ok: c.serverOk, broken: c.serverBroken, none: c.serverNone } as const;
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.server,
            SERVER_MODES.map((m) => ({ key: m, text: text[m], on: params.server === m, run: () => start({ ...params, server: m }) })),
          )}
        </div>
      );
    }
    if (n === 'istemci') {
      const text = { dual: c.clientDual, v6: c.clientV6 } as const;
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(
            c.client,
            CLIENT_MODES.map((m) => ({ key: m, text: text[m], on: params.client === m, run: () => start({ ...params, client: m }) })),
          )}
          {group(c.big, [
            { key: 'yok', text: c.bigNo, on: !params.big, run: () => start({ ...params, big: false }) },
            { key: 'var', text: c.bigYes, on: params.big, run: () => start({ ...params, big: true }) },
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
    if (selectedHop && shownLeg) return { kind: 'packet', title: c.packet, layers: frames[shownLeg.frame]?.layers.map((l) => l.title) ?? [] };
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if (isNode(active)) {
      const n = active;
      const s = stackOf(params, n);
      const lines: string[] = [];
      if (n === 'istemci') lines.push(params.client === 'dual' ? fill(c.addr, { ip6: CLIENT6, ip4: CLIENT4 }) : fill(c.addr6, { ip6: CLIENT6 }));
      else if (n === 'sunucu') {
        lines.push(params.server === 'ok' ? c.serverOkText : params.server === 'broken' ? c.serverBrokenText : c.serverNoneText);
        lines.push(params.server === 'none' ? fill(c.addr4, { ip4: SERVER4 }) : fill(c.addr, { ip6: SERVER6, ip4: SERVER4 }));
      } else if (n === 'dns') {
        lines.push(fill(c.addr, { ip6: DNS6, ip4: addr4('r1-dns', 'dns') }));
        if (params.client === 'v6') lines.push(c.dns64);
      } else {
        lines.push(s === 'dual' ? c.stackDual : s === 'v4' ? c.stackV4 : c.stackV6);
        const t = run.tunnel;
        if (t && (n === t.entry || n === t.exit)) {
          const peer = n === t.entry ? t.exit : t.entry;
          // Öbür ucun adresi, tünelin içine bakan bağlantıdaki adresidir.
          const inside = PATH[PATH.indexOf(peer) + (peer === t.exit ? -1 : 1)] as NodeId;
          lines.push(fill(c.tunnelEnd, { peer: sceneNames[peer], ip: addr4(linkOf(peer, inside), peer) }));
        }
        if (n === 'r1' && params.client === 'v6') lines.push(fill(c.nat64, { ip: NAT64_IP }));
      }
      return { ...base, extra: lines.join(' ') };
    }
    if (isLink(active)) {
      const cr = carries(params, active);
      const [a, b] = linkEnds(active);
      const t = run.tunnel;
      const inTunnel = !!t && PATH.indexOf(a) >= PATH.indexOf(t.entry) && PATH.indexOf(b) <= PATH.indexOf(t.exit) && active !== 'r1-dns';
      const addr = [
        cr.v6 ? `${sceneNames[a]} ${addr6(active, a)}, ${sceneNames[b]} ${addr6(active, b)}.` : '',
        cr.v4 ? `${sceneNames[a]} ${addr4(active, a)}, ${sceneNames[b]} ${addr4(active, b)}.` : '',
      ];
      const kind = cr.v4 && cr.v6 ? c.linkBoth : cr.v4 ? c.linkV4 : cr.v6 ? c.linkV6 : c.linkNone;
      return { ...base, extra: [kind, inTunnel ? c.linkTunnel : '', ...addr].filter(Boolean).join(' ') };
    }
    return base;
  })();

  const shownFrame = shownLeg ? frames[shownLeg.frame] : undefined;
  // Terminal, seçili router tünelin bir ucuysa onun tünel ayarını, değilse istemcideki curl çıktısını gösterir.
  const routerLines = isNode(active) ? tunnelLines(run, active) : null;
  const termTitle = routerLines && isNode(active) ? sceneNames[active] : sceneNames.istemci;
  const termLines = routerLines ?? curlLines(run, now);
  const tabs: Tab[] = [
    { id: 'wireshark', label: ui.tabWireshark, empty: !shownFrame, node: <WiresharkPaneli frame={shownFrame} ui={ui} /> },
    {
      id: 'terminal',
      label: ui.terminal,
      node: <TerminalPaneli term={{ id: 'terminal', title: termTitle, lines: termLines.length > 0 ? termLines : ['$'], highlight: -1 }} ui={ui} />,
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici gecis dar' : 'oynatici gecis'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <GecisSahnesi plan={plan} now={now} selection={selection} title={sceneTitle} layout={narrow ? GECIS_NARROW : GECIS_WIDE} labels={strings.scene} shown={stripFrame} />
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
