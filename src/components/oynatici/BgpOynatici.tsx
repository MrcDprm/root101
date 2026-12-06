import type { Timeline } from '@root101/cekirdek';
import { useMemo, useRef, useState } from 'react';
import { frameView } from '@/lib/cerceve.ts';
import { renderText } from '@/lib/deney.ts';
import {
  ASES,
  ASN,
  BGP_LESSON,
  BGP_NARROW,
  BGP_WIDE,
  brokenAt,
  experiment as buildExperiment,
  HIJACKERS,
  HOME,
  lesson,
  linkEnds,
  linkIp,
  LINKS,
  lookup,
  NARROW_PREFIX,
  neighborsOf,
  OWNER,
  PREFER_ASES,
  PREFIX,
  PREPENDS,
  PROVIDER,
  relation,
  ROUTER_ID,
  sameParams,
  showIpBgp,
  tablesAt,
  waveAt,
  withPrefer,
  type AsId,
  type BgpParams,
  type BgpPlan,
  type LinkId,
} from '@/lib/bgp.ts';
import { clockOf } from '@/lib/csma.ts';
import { bgpLabTexts } from '@/i18n/bgp-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import BgpSahnesi, { asName, BGP_PARTS, packetLabel } from '../sahneler/BgpSahnesi.tsx';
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
  // AS'lerin ve bağlantıların adı ve görevi: as1, as1-as2 gibi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: BgpParams;
  readonly plan: BgpPlan;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Adım metinlerinde AS'lerin adı, yani AS numarası; dilden bağımsızdır.
const NAMES: Readonly<Record<string, string>> = Object.fromEntries(ASES.map((a) => [a, asName(a)]));
const isAs = (id: string | null): id is AsId => id !== null && (ASES as readonly string[]).includes(id);
const isLink = (id: string | null): id is LinkId => id !== null && (LINKS as readonly string[]).includes(id);

// BGP konusunun oynatıcısı. Kişi bir AS'in tercih ettiği komşuyu, önek sahibinin AS_PATH uzatmasını ya da öneki ele
// geçiren AS'i seçer, bir bağlantıyı kopartır; benzetim UPDATE turlarını, yol seçimini ve ping'in yolunu yeniden üretir.
export default function BgpOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = bgpLabTexts[lang];
  const [lessonPlan] = useState(() => lesson().plan);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? BGP_LESSON;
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
  const tables = tablesAt(plan, now);

  const start = (next: BgpParams) => {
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

  const active = selected && ((BGP_PARTS as readonly string[]).includes(selected) || current.some((h) => `paket-${h.index}` === selected)) ? selected : null;
  const selectedHop = current.find((h) => `paket-${h.index}` === active);
  // Ekran okuyucu adı sahnede görünen yazıyla başlar: AS64500 gibi. Bağlantıların adı kartınkiyle aynıdır.
  const names: Record<string, string> = Object.fromEntries(BGP_PARTS.map((id) => [id, NAMES[id] ? `${NAMES[id]}, ${parts[id]?.ad ?? id}` : (parts[id]?.ad ?? id)]));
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
    if (isAs(active)) {
      const a = active;
      const hijack = params.hijack;
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {PREFER_ASES.includes(a) &&
            group(c.prefer, [
              { key: 'yok', text: c.preferNone, on: params.prefer[a] === null, run: () => start(withPrefer(params, a, null)) },
              ...neighborsOf(a).map((nb) => ({ key: nb, text: NAMES[nb] ?? nb, on: params.prefer[a] === nb, run: () => start(withPrefer(params, a, nb)) })),
            ])}
          {/* İki büyük sağlayıcı birbirini seçerse öbürünün seçimi sıfırlanır; kişi bunu kartta okur. */}
          {neighborsOf(a).some((nb) => relation(a, nb) === 'peer') && <p className="deney-baslik">{c.preferPeer}</p>}
          {a === OWNER &&
            (['as2', 'as3'] as const).map((nb) => (
              <div key={nb}>
                {group(
                  fill(c.prepend, { nb: NAMES[nb] ?? nb }),
                  PREPENDS.map((n) => ({
                    key: `${n}`,
                    text: n === 0 ? c.prependNone : fill(c.prependOption, { n }),
                    on: params.prepend[nb] === n,
                    run: () => start({ ...params, prepend: { ...params.prepend, [nb]: n } }),
                  })),
                )}
              </div>
            ))}
          {HIJACKERS.includes(a) &&
            group(c.hijack, [
              { key: 'yok', text: c.hijackNone, on: hijack?.by !== a, run: () => start({ ...params, hijack: hijack?.by === a ? null : hijack }) },
              { key: '24', text: fill(c.hijackSame, { prefix: PREFIX }), on: hijack?.by === a && hijack.len === 24, run: () => start({ ...params, hijack: { by: a, len: 24 } }) },
              { key: '25', text: fill(c.hijackNarrow, { prefix: NARROW_PREFIX }), on: hijack?.by === a && hijack.len === 25, run: () => start({ ...params, hijack: { by: a, len: 25 } }) },
            ])}
        </div>
      );
    }
    if (isLink(active)) {
      const l = active;
      return (
        <div className="deney" role="group" aria-label={ui.labTry}>
          {group(c.link, [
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
    if (isAs(active)) {
      const hit = lookup(tables[active]);
      const head = { asn: ASN[active], rid: ROUTER_ID[active] };
      const extra = !hit
        ? fill(c.asNone, { ...head, prefix: PREFIX })
        : hit.route.from === null
          ? fill(c.asOwn, { ...head, prefix: hit.prefix })
          : fill(c.asBest, { ...head, prefix: hit.prefix, nb: NAMES[hit.route.from] ?? hit.route.from, path: hit.route.path.join(' '), lp: hit.route.lp });
      return { ...base, extra };
    }
    if (isLink(active)) {
      const [a, b] = linkEnds(active);
      const pr = PROVIDER[active];
      const kind = pr === null ? c.linkPeer : fill(c.linkTransit, { p: NAMES[pr] ?? pr, c: NAMES[pr === a ? b : a] ?? '' });
      const addr = fill(c.linkAddr, { ipa: `${NAMES[a]} ${linkIp(active, a)}`, ipb: `${NAMES[b]} ${linkIp(active, b)}` });
      return { ...base, extra: [kind, addr, params.broken === active ? c.linkBroken : ''].filter(Boolean).join(' ') };
    }
    return base;
  })();

  // Wireshark'ta seçilen mesaj, yoksa bu dalganın ilk çerçevesi gösterilir.
  const shownHop = selectedHop ?? current[0];
  const shownFrame = shownHop ? frames[shownHop.frame] : undefined;
  // Tablo ve terminal seçili AS'inkini, seçim yoksa kullanıcının ağınınkini gösterir; onda iki yol yan yana durur.
  const tableAs: AsId = isAs(active) ? active : HOME;
  const broken = brokenAt(plan, now);
  const tabs: Tab[] = [
    { id: 'wireshark', label: ui.tabWireshark, empty: !shownFrame, node: <WiresharkPaneli frame={shownFrame} ui={ui} /> },
    {
      id: 'terminal',
      label: ui.terminal,
      node: <TerminalPaneli term={{ id: 'terminal', title: NAMES[tableAs] ?? tableAs, lines: showIpBgp(tables[tableAs], tableAs, (l) => l !== broken), highlight: -1 }} ui={ui} />,
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici bgp dar' : 'oynatici bgp'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <BgpSahnesi plan={plan} now={now} selection={selection} title={sceneTitle} layout={narrow ? BGP_NARROW : BGP_WIDE} labels={strings.scene} tableAs={tableAs} />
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
