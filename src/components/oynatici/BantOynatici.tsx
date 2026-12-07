import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { localNumbers, renderText } from '@/lib/deney.ts';
import { clockOf } from '@/lib/csma.ts';
import {
  BANT_DEFAULT,
  BANT_NARROW,
  BANT_WIDE,
  bitsText,
  experiment as buildExperiment,
  FIBER_RATES,
  fmt,
  frameAt,
  lesson,
  linkAt,
  LINKS,
  SAT_RATES,
  sameParams,
  SIZE_BITS,
  SIZE_NAMES,
  SIZES,
  type BantParams,
  type BantRun,
  type Link,
} from '@/lib/bant.ts';
import { bantLabTexts } from '@/i18n/bant-deney.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import BantSahnesi, { BANT_PARTS } from '../sahneler/BantSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // Parçaların adı ve görevi: iki bilgisayar, uydu ve iki bağlantı.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
}

interface Experiment {
  readonly params: BantParams;
  readonly run: BantRun;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

// Bant genişliği, veri hızı ve gecikme konusunun oynatıcısı. Kişi A'dan mesajın boyunu, bağlantılardan hızlarını
// değiştirir; benzetim olayların sırasını, süreleri ve metinleri yeniden üretir.
export default function BantOynatici({ timeline: lessonTimeline, steps: lessonSteps, ui, sceneTitle, parts, extras }: Props) {
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const strings = bantLabTexts[lang];
  const c = strings.controls;
  const [lessonRun] = useState(() => lesson().run);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [count, setCount] = useState(0);
  const params = experiment?.params ?? BANT_DEFAULT;
  const run = experiment?.run ?? lessonRun;
  const timeline = experiment?.timeline ?? lessonTimeline;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const f = frameAt(run, now);
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });

  const start = (next: BantParams) => {
    // Zaten seçili olan ayar deneyi yeniden kurmaz, oynatma da durmaz.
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
        if (!t) return { id: s.id, baslik: '', metin: '' };
        const r = renderText(t, strings.steps, {}, strings.and);
        return { id: s.id, baslik: r.baslik, metin: localNumbers(r.metin, lang) };
      }),
    });
    // Kişi ayarları art arda değiştirebilsin diye oynatma durur; adımı korunur.
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(player.step, built.timeline.steps.length - 1), play: false });
  };
  const backToLesson = () => {
    setExperiment(null);
    dispatch({ type: 'pause' });
    dispatch({ type: 'goto', step: 0 });
  };

  const active = selected && (BANT_PARTS as readonly string[]).includes(selected) ? selected : null;
  const linkOf = (id: string | null): Link | null => (id === 'uydu' || id === 'hat-uydu' ? 'uydu' : id === 'hat-fiber' ? 'fiber' : null);
  const selection = {
    selected: active,
    names: Object.fromEntries(BANT_PARTS.map((id) => [id, parts[id]?.ad ?? id])),
    onSelect: (id: string) => {
      dispatch({ type: 'pause' });
      setSelected((s) => (s === id ? null : id));
    },
  };

  const group = (label: string, options: readonly { key: string; text: string; on: boolean; run: () => void }[]) => (
    <div className="deney" role="group" aria-label={ui.labTry}>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.on} className="deney-dugme" onClick={o.run}>
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
  const selectedLink = linkOf(active);
  const controls = (() => {
    if (active === 'a')
      return group(
        c.size,
        SIZES.map((s) => ({ key: s, text: SIZE_NAMES[s], on: params.size === s, run: () => start({ ...params, size: s }) })),
      );
    if (selectedLink === 'uydu')
      return group(
        c.rate,
        SAT_RATES.map((r) => ({ key: String(r), text: fill(c.rateValue, { rate: r }), on: params.sat === r, run: () => start({ ...params, sat: r }) })),
      );
    if (selectedLink === 'fiber')
      return group(
        c.rate,
        FIBER_RATES.map((r) => ({ key: String(r), text: fill(c.rateValue, { rate: r }), on: params.fiber === r, run: () => start({ ...params, fiber: r }) })),
      );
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
    const base = { kind: 'device' as const, title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '' };
    if (active === 'a') return { ...base, extra: fill(c.aNow, { size: SIZE_NAMES[run.params.size], bits: bitsText(SIZE_BITS[run.params.size]) }) };
    if (selectedLink) {
      const l = run.links[selectedLink];
      return { ...base, extra: localNumbers(fill(c.linkNow, { rate: l.rate, prop: fmt(l.prop), bdp: bitsText(l.bdp) }), lang) };
    }
    return base;
  })();

  // Süreler tablosu: her bağlantının hızı; iletim, yayılma ve toplam süre gerçekleştikçe dolar.
  const rows = LINKS.map((link) => {
    const l = run.links[link];
    const s = linkAt(run, link, f.t);
    const state = f.t <= 0 ? 'bekliyor' : s.sent < 1 ? 'gonderiyor' : s.received < 1 ? 'yolda' : 'bitti';
    return {
      link,
      rate: l.rate,
      trans: s.sent >= 1 ? l.trans : null,
      prop: f.t >= l.prop ? l.prop : null,
      total: state === 'bitti' ? l.total : null,
      thr: state === 'bitti' ? l.throughput : null,
      state,
    } as const;
  });
  const cell = (x: number | null, digits = 2) => (x === null ? '' : new Intl.NumberFormat(lang, { maximumFractionDigits: digits }).format(x));
  const tabs: Tab[] = [
    {
      id: 'sureler',
      label: c.table,
      node: (
        <div className="panel tablo-paneli">
          <h3>{c.table}</h3>
          <div className="kaydirma">
            <table>
              <thead>
                <tr>
                  {(['link', 'rate', 'trans', 'prop', 'total', 'thr', 'state'] as const).map((k) => (
                    <th key={k} scope="col">
                      {c.cols[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.link}>
                    <th scope="row">{strings.scene.links[r.link]}</th>
                    <td className="mono">{number.format(r.rate)}</td>
                    <td className="mono">{cell(r.trans)}</td>
                    <td className="mono">{cell(r.prop)}</td>
                    <td className="mono">{cell(r.total)}</td>
                    <td className="mono">{cell(r.thr, r.thr !== null && r.thr < 1 ? 2 : 1)}</td>
                    <td>{c.states[r.state]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ),
    },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici bant dar' : 'oynatici bant'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <BantSahnesi run={run} now={now} selection={selection} title={sceneTitle} layout={narrow ? BANT_NARROW : BANT_WIDE} labels={strings.scene} />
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
