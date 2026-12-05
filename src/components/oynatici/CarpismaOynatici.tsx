import type { Timeline } from '@root101/cekirdek';
import { useRef, useState } from 'react';
import { clockOf, csma, CSMA_NARROW, CSMA_WIDE, events, FRAMES, frameBits, LENGTHS, PICKS, sameParams, simulate, type CsmaParams, type CsmaRun } from '@/lib/csma.ts';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import CarpismaSahnesi, { CSMA_PARTS } from '../sahneler/CarpismaSahnesi.tsx';
import BilgiKarti, { type CardContent } from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import type { StepText } from './Kontroller.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
  readonly ui: UiStrings;
  readonly sceneTitle: string;
  // İstasyonların ve kablonun adı ve görevi: istasyon-a, kablo gibi.
  readonly parts: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly extras: TopicExtras;
  // Dersin ayarları. Adım metinleri {değişken} yerleri doldurulmamış şablonlardır ve hepsi gelir: ayara göre adımlar değişir.
  readonly lab: CsmaParams;
  readonly stepTexts: Readonly<Record<string, { readonly baslik: string; readonly metin: string }>>;
}

interface Experiment {
  readonly params: CsmaParams;
  readonly run: CsmaRun;
  readonly timeline: Timeline;
  readonly steps: readonly StepText[];
}

const EVENT_TEXT = {
  start: 'csmaEvStart',
  detect: 'csmaEvDetect',
  stop: 'csmaEvStop',
  finish: 'csmaEvFinish',
  backoff: 'csmaEvBackoff',
  defer: 'csmaEvDefer',
  garbled: 'csmaEvGarbled',
  received: 'csmaEvReceived',
} as const;

// CSMA/CD konusunun oynatıcısı. Kişi kablo uzunluğunu, çerçeve boyunu ve geri çekilmedeki k seçimlerini değiştirir;
// benzetim yeniden çalışır, şema ve adımlar ona göre yazılır.
export default function CarpismaOynatici({ timeline: lesson, steps: lessonSteps, ui, sceneTitle, parts, extras, lab, stepTexts }: Props) {
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  const [lessonRun] = useState(() => simulate(lab));
  const params = experiment?.params ?? lab;
  const run = experiment?.run ?? lessonRun;
  const timeline = experiment?.timeline ?? lesson;
  const steps = experiment?.steps ?? lessonSteps;
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);
  const [selected, setSelected] = useState<string | null>(null);
  const now = clockOf(frame);
  const lang = ui.lang === 'en' ? 'en' : 'tr';
  // Şemadaki, adım metnindeki ve tablodaki zaman aynı yazılır: binlik ayırıcı yok, ondalık dilin işaretiyle.
  const num = (n: number) => n.toLocaleString(lang, { useGrouping: false, maximumFractionDigits: 1 });

  const current = steps[player.step];
  const names = Object.fromEntries(CSMA_PARTS.map((id) => [id, parts[id]?.ad ?? id]));
  const active = selected && names[selected] ? selected : null;

  // Ayar değişince benzetim yeniden çalışır; adım sayısı değişebildiği için kişi bulunduğu adımda ya da son adımda kalır.
  const change = (next: CsmaParams) => {
    if (sameParams(next, params)) return;
    const built = csma(next);
    const nextSteps = built.timeline.steps.map((st) => {
      const t = stepTexts[st.id];
      return { id: st.id, baslik: fill(t?.baslik ?? '', built.vars), metin: fill(t?.metin ?? '', built.vars) };
    });
    setExperiment(sameParams(next, lab) ? null : { params: next, run: built.run, timeline: built.timeline, steps: nextSteps });
    dispatch({ type: 'pause' });
    setResume({ step: Math.min(player.step, nextSteps.length - 1), play: false });
  };

  const group = (label: string, options: readonly { key: string; text: string; on: boolean; next: CsmaParams }[]) => (
    <>
      <p className="deney-baslik">{label}</p>
      <div className="deney-secenekler" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.on} className="deney-dugme" onClick={() => change(o.next)}>
            {o.text}
          </button>
        ))}
      </div>
    </>
  );
  // Ayarlar bütün şemayı etkilediği için her parçanın kartında durur.
  const controls = (
    <div className="deney" role="group" aria-label={ui.labTry}>
      {group(
        ui.csmaLength,
        LENGTHS.map((l) => ({ key: `${l}`, text: `${l} m`, on: params.length === l, next: { ...params, length: l } })),
      )}
      {group(
        ui.csmaFrame,
        FRAMES.map((f) => ({ key: `${f}`, text: fill(ui.csmaBytes, { n: f }), on: params.frame === f, next: { ...params, frame: f } })),
      )}
      {group(
        ui.csmaPick,
        PICKS.map((p) => ({ key: p.join('-'), text: fill(ui.csmaPickOption, { a: p[0], b: p[1] }), on: params.pick[0] === p[0] && params.pick[1] === p[1], next: { ...params, pick: p } })),
      )}
    </div>
  );
  const notice = experiment ? (
    <p className="deney-notu">
      <span>{ui.labRunning}</span>
      <button type="button" className="deney-dugme" onClick={() => change(lab)}>
        {ui.labBack}
      </button>
    </p>
  ) : undefined;
  const card = ((): CardContent | null => {
    if (!active) return null;
    const extra =
      active === 'kablo'
        ? fill(ui.csmaCableExtra, { tau: num(run.tau), m: params.length })
        : active === 'istasyon-c'
          ? undefined
          : fill(ui.csmaFrameExtra, { n: params.frame, bits: frameBits(params.frame) });
    return { kind: 'device', title: parts[active]?.ad ?? active, text: parts[active]?.rol ?? '', ...(extra ? { extra } : {}) };
  })();
  // Kutuda görünen harf, ekran okuyucunun okuduğu adın başındadır.
  const labels = Object.fromEntries(CSMA_PARTS.map((id) => [id, id === 'kablo' ? (names[id] ?? id) : `${id.slice(-1).toUpperCase()}, ${names[id] ?? id}`]));
  const selection = { selected: active, names: labels, onSelect: (id: string) => setSelected((s) => (s === id ? null : id)) };

  // Şema son gönderimin başında kesilir; son adım bitince son çerçevenin bitişi ve C'nin alışı da tabloya girer.
  const finished = player.step === steps.length - 1 && player.progress >= 1;
  const rows = events(run).filter((e) => finished || e.t <= now);
  const eventsTab: Tab = {
    id: 'olaylar',
    label: ui.csmaEvents,
    empty: rows.length === 0,
    node: (
      <div className="panel tablo-paneli">
        <h3>{ui.csmaEvents}</h3>
        <div className="kaydirma" tabIndex={0} role="region" aria-label={ui.csmaEvents}>
          <table>
            <thead>
              <tr>
                <th scope="col">{ui.csmaTime}</th>
                <th scope="col">{ui.csmaWho}</th>
                <th scope="col">{ui.csmaEvent}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e, i) => (
                <tr key={i} className={i === rows.length - 1 ? 'son' : undefined}>
                  <td className="mono">{num(e.t)}</td>
                  <td>{e.who.toUpperCase()}</td>
                  <td>{fill(ui[EVENT_TEXT[e.kind]], { k: e.k ?? 0, wait: e.wait ?? 0 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    ),
  };

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici carpisma dar' : 'oynatici carpisma'}
      label={sceneTitle}
      onKeyDown={onKeyDown}
      scene={
        <div className="sahne">
          <CarpismaSahnesi run={run} now={now} selection={selection} title={sceneTitle} unit={ui.csmaUnit} layout={narrow ? CSMA_NARROW : CSMA_WIDE} format={num} />
        </div>
      }
      card={
        card ? (
          <BilgiKarti content={card} ui={ui} onClose={() => setSelected(null)} controls={controls} />
        ) : (
          <p className="ipucu secim-ipucu">{ui.csmaLabHint}</p>
        )
      }
      notice={notice}
      step={current}
      player={player}
      dispatch={dispatch}
      steps={steps}
      heading={extras.heading}
      selectedId={active}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={[eventsTab, ...extraTabs(extras, ui)]}
      ui={ui}
    />
  );
}
