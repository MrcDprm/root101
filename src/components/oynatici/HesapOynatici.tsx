import type { SceneState } from '@root101/cekirdek';
import { Scene } from '@root101/cizim';
import { useInputBox } from '@root101/cekirdek/react';
import { useId, useRef, useState, type FormEvent } from 'react';
import BaslikYapisi from '@/components/sahneler/BaslikYapisi.tsx';
import SinyalSahnesi from '@/components/sahneler/SinyalSahnesi.tsx';
import GrafikSahnesi, { LEGEND_IDS } from '@/components/sahneler/GrafikSahnesi.tsx';
import BitIzgarasi, { bitRows, borrowOf, diffOf, layoutOf, prefixOf } from '@/components/sahneler/BitIzgarasi.tsx';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { frameToScene, tableOf, terminals } from '@/lib/ag.ts';
import { HEADER_NARROW, HEADER_WIDE, headerCells } from '@/lib/baslik.ts';
import { buildTimeline, generators, textKeyOf, type GeneratorId, type NumberField } from '@/lib/hesap/index.ts';
import { barOf, headerOf } from '@/lib/hesap/parcalama.ts';
import { signalOf } from '@/lib/hesap/hatkodlama.ts';
import { SIGNAL_NARROW, SIGNAL_WIDE } from '@/lib/sinyal.ts';
import { chartOf } from '@/lib/hesap/tikaniklik.ts';
import { CHART_NARROW, CHART_WIDE } from '@/lib/grafik.ts';
import { tagScaleFor } from '@/lib/odak.ts';
import BilgiKarti from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import GrafFormu from './GrafFormu.tsx';
import Kontroller, { type StepText } from './Kontroller.tsx';
import SayiFormu from './SayiFormu.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useNarrow, useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly generator: GeneratorId;
  readonly input: string;
  // Üreticinin verebileceği bütün adımların metinleri; {ag} gibi yerler o adımın hesaplanan değerleriyle doldurulur.
  readonly stepTexts: Readonly<Record<string, { readonly baslik: string; readonly metin: string }>>;
  readonly rowLabels: Readonly<Record<string, string>>;
  readonly inputLabel: string;
  readonly inputHint: string;
  // Sayı kutularının etiketleri; yalnızca birkaç sayıyla girilen konularda.
  readonly fieldLabels?: Readonly<Record<string, string>>;
  // Sahnede tıklanabilen parçaların adı ve görevi, örneğin sinyal sahnesinin satırları.
  readonly parts?: Readonly<Record<string, { readonly ad: string; readonly rol: string }>>;
  readonly errors: Readonly<Record<string, string>>;
  readonly ui: UiStrings;
  readonly title: string;
  readonly extras: TopicExtras;
}

const varsOf = (frame: SceneState): Record<string, string | number> => {
  const v = Object.values(frame).find((e) => e.kind === 'vars') ?? {};
  return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'kind' && k !== 'opacity')) as Record<string, string | number>;
};

// Adımları algoritmanın ürettiği konuların oynatıcısı. Kullanıcı girdiyi değiştirip yeniden hesaplatabilir.
export default function HesapOynatici({ generator, input, stepTexts, rowLabels, inputLabel, inputHint, fieldLabels = {}, parts = {}, errors, ui, title, extras }: Props) {
  const inputId = useId();
  const errorId = useId();
  const box = useInputBox(input, (text) => {
    const r = buildTimeline(generator, text);
    return r.ok ? { ok: true, value: r } : { ok: false, error: r.error };
  });
  const built = box.result;
  const error = box.error === null ? null : (errors[box.error] ?? box.error);
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(built.timeline);
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);

  const steps: StepText[] = built.timeline.steps.map((s, i) => {
    const vars = varsOf(states[i] ?? {});
    const text = stepTexts[textKeyOf(s.id)];
    return { id: s.id, baslik: fill(text?.baslik ?? s.id, vars), metin: fill(text?.metin ?? '', vars) };
  });
  const current = steps[player.step];
  const range = Object.values(frame).find((e) => e.kind === 'range');
  const formula = Object.values(frame).find((e) => e.kind === 'formula');
  const table = tableOf(frame);
  const config = generators[generator];
  const tableText = 'table' in config ? config.table : { title: 'algorithmTable', first: 'stepColumn' } as const;

  // Başlık yapısı olan konularda bir alana tıklayınca ne işe yaradığı açılır.
  const header = headerOf(frame);
  const cells = header ? headerCells(header.frame, 0) : [];
  const [picked, setPicked] = useState<string | null>(null);
  const pickedCell = cells.find((c) => c.id === picked);
  // Sinyal sahnesi: satırın adına tıklayınca o kodlamanın kuralı açılır.
  const signal = signalOf(frame);
  const pickedRow = signal && picked?.startsWith('satir-') ? picked.slice(6) : null;
  // Grafik sahnesi: kayıp olaylarına ve açıklamalara tıklanır; kart, olayın ya da çizginin anlamını verir.
  const chart = chartOf(frame);
  const chartNames: Record<string, string> = {};
  const chartParts: Record<string, string> = {};
  if (chart) {
    for (const id of LEGEND_IDS) {
      chartNames[`lejant-${id}`] = rowLabels[id] ?? id;
      chartParts[`lejant-${id}`] = id;
    }
    for (const r of chart.rounds) {
      if (!r.event || r.round + 1 > chart.shown + 0.001) continue;
      chartNames[`olay-${r.round}`] = `${rowLabels[r.event] ?? r.event}, ${parts[r.event]?.ad ?? ''}`;
      chartParts[`olay-${r.round}`] = r.event;
    }
  }
  const pickedPart = picked && chartParts[picked] ? parts[chartParts[picked] as string] : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    box.submit();
  };

  const form = config.form;
  const formEl = (
    <form className="deneme" onSubmit={submit} noValidate aria-describedby={error ? errorId : undefined}>
      {form === 'text' ? (
        <>
          <label htmlFor={inputId}>{inputLabel}</label>
          <div className="satir">
            <input
              id={inputId}
              value={box.draft}
              onChange={(e) => box.setDraft(e.target.value)}
              inputMode={'inputMode' in config ? config.inputMode : 'text'}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            <button type="submit">{ui.calculate}</button>
          </div>
        </>
      ) : form === 'numbers' ? (
        <fieldset className="sayilar">
          <legend>{inputLabel}</legend>
          <SayiFormu
            value={box.draft}
            onChange={box.setDraft}
            fields={'fields' in config ? (config.fields as readonly NumberField[]) : []}
            labels={fieldLabels}
            invalid={!!error}
          />
          <div className="satir">
            <button type="submit">{ui.calculate}</button>
          </div>
        </fieldset>
      ) : (
        <>
          <GrafFormu
            value={box.draft}
            onChange={box.setDraft}
            sourceLabel={ui.sourceNode}
            costsLabel={inputLabel}
            invalid={!!error}
          />
          <div className="satir">
            <button type="submit">{ui.calculate}</button>
          </div>
        </>
      )}
      {error ? (
        <p className="hata" id={errorId} role="alert">
          {error}
        </p>
      ) : (
        <p className="ipucu">{inputHint}</p>
      )}
    </form>
  );

  const sceneNode = header ? (
    <div className="sahne baslik-sahne">
      <BaslikYapisi
        cells={cells}
        changed={header.changed}
        bar={barOf(frame)}
        layout={narrow ? HEADER_NARROW : HEADER_WIDE}
        title={title}
        dataLabel={fill((barOf(frame)?.caption && rowLabels[barOf(frame)?.caption ?? '']) || ui.dataBytes, { n: barOf(frame)?.total ?? 0 })}
        changedLabel={ui.changedField}
        selection={{
          selected: pickedCell ? pickedCell.id : null,
          names: Object.fromEntries(cells.map((c) => [c.id, `${c.name} ${c.value}`])),
          onSelect: (id: string) => setPicked((s) => (s === id ? null : id)),
        }}
      />
    </div>
  ) : chart ? (
    <div className="sahne grafik-sahne">
      <GrafikSahnesi
        chart={chart}
        layout={narrow ? CHART_NARROW : CHART_WIDE}
        labels={rowLabels}
        title={title}
        selection={{
          selected: pickedPart ? picked : null,
          names: chartNames,
          onSelect: (id: string) => setPicked((s) => (s === id ? null : id)),
        }}
      />
    </div>
  ) : signal ? (
    <div className="sahne sinyal-sahne">
      <SinyalSahnesi
        signal={signal}
        layout={narrow ? SIGNAL_NARROW : SIGNAL_WIDE}
        labels={rowLabels}
        title={title}
        selection={{
          selected: pickedRow ? `satir-${pickedRow}` : null,
          names: Object.fromEntries(Object.keys(parts).map((k) => [`satir-${k}`, rowLabels[k] ?? k])),
          onSelect: (id: string) => setPicked((s) => (s === id ? null : id)),
        }}
      />
    </div>
  ) : built.scene ? (
    <div className="sahne">
      {/* Telefonda sahnenin tamamı görünür; etiketler okunur kalsın diye büyür. */}
      <Scene spec={frameToScene(built.scene, frame)} title={title} tagScale={narrow ? tagScaleFor(built.scene.width) : 1} />
    </div>
  ) : (
    <div className="sahne bit-sahne">
      <BitIzgarasi
        rows={bitRows(frame)}
        prefix={prefixOf(frame)}
        layout={layoutOf(frame)}
        diff={diffOf(frame)}
        borrow={borrowOf(frame)}
        labels={rowLabels}
        netLabel={ui.networkPart}
        hostLabel={ui.hostPart}
        borrowLabel={ui.borrowedBits}
      />
      {range && (
        <p className="aralik" style={typeof range.opacity === 'number' ? { opacity: range.opacity } : undefined}>
          <span>{ui.usableRange}</span> <strong className="mono">{String(range.first)}</strong> –{' '}
          <strong className="mono">{String(range.last)}</strong>, {fill(ui.addressCount, { n: String(range.count) })}
        </p>
      )}
    </div>
  );

  // Seçilen parçanın kartı; seçim yoksa sahnenin türüne göre ipucu. Bit ızgarasında seçilecek parça yoktur.
  const close = () => setPicked(null);
  const cardNode = pickedCell ? (
    <BilgiKarti content={{ kind: 'device', title: pickedCell.name, text: ui.lang === 'en' ? pickedCell.en : pickedCell.tr }} ui={ui} onClose={close} />
  ) : pickedPart ? (
    <BilgiKarti content={{ kind: 'device', title: pickedPart.ad, text: pickedPart.rol }} ui={ui} onClose={close} />
  ) : pickedRow && parts[pickedRow] ? (
    <BilgiKarti content={{ kind: 'device', title: parts[pickedRow].ad, text: parts[pickedRow].rol }} ui={ui} onClose={close} />
  ) : header ? (
    <p className="ipucu secim-ipucu">{ui.headerHint}</p>
  ) : chart ? (
    <p className="ipucu secim-ipucu">{ui.chartHint}</p>
  ) : signal ? (
    <p className="ipucu secim-ipucu">{ui.signalHint}</p>
  ) : null;

  // Sekmeler bütün adımlarda aynı kalsın diye, bir adımda bile görünen panel için sekme açılır.
  const hasTable = states.some((s) => tableOf(s));
  const hasFormula = states.some((s) => Object.values(s).some((e) => e.kind === 'formula'));
  const terminalIds = [...new Set(states.flatMap((s) => terminals(s).map((x) => x.id)))];
  const terms = terminals(frame);
  const tabs: Tab[] = [
    ...(hasTable
      ? [
          {
            id: 'tablo',
            label: ui[tableText.title],
            empty: !table,
            node: table ? (
              <div className="panel tablo-paneli">
                <h3>{ui[tableText.title]}</h3>
                {/* Tablo dar alanda yana kayar; klavyeyle de kaydırılabilsin diye odaklanabilir bir bölgedir. */}
                <div className="kaydirma" tabIndex={0} role="region" aria-label={ui[tableText.title]}>
                  <table>
                    <thead>
                      <tr>
                        {table.header.map((h, i) => (
                          <th key={i} scope="col">
                            {i === 0 ? ui[tableText.first] : (rowLabels[h] ?? h)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((r, i) => (
                        <tr key={i} className={i === table.rows.length - 1 ? 'son' : undefined}>
                          {r.map((c, j) => (
                            <td key={j} className={rowLabels[c] ? undefined : 'mono'}>
                              {rowLabels[c] ?? c}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="bos">{ui.emptyTable}</p>
            ),
          },
        ]
      : []),
    ...(hasFormula
      ? [
          {
            id: 'hesap',
            label: ui.formula,
            empty: !formula,
            node: formula ? (
              <div className="panel formul">
                <h3>{ui.formula}</h3>
                <p className="mono">{String(formula.text)}</p>
              </div>
            ) : (
              <p className="bos">{ui.notYet}</p>
            ),
          },
        ]
      : []),
    ...terminalIds.map((tid) => {
      const term = terms.find((x) => x.id === tid);
      const title = term?.title ?? states.flatMap((s) => terminals(s)).find((x) => x.id === tid)?.title ?? '';
      return { id: tid, label: `${ui.terminal} ${title}`, empty: !term, node: term ? <TerminalPaneli term={term} ui={ui} /> : <p className="bos">{ui.notYet}</p> };
    }),
    { id: 'deneme', label: ui.tryTab, node: formEl },
    ...extraTabs(extras, ui),
  ];

  return (
    <Duzen
      rootRef={rootRef}
      className={narrow ? 'oynatici hesap dar' : 'oynatici hesap'}
      label={title}
      onKeyDown={onKeyDown}
      scene={sceneNode}
      card={cardNode}
      step={current}
      controls={<Kontroller player={player} dispatch={dispatch} steps={steps} ui={ui} />}
      selectedId={pickedCell || pickedPart || (pickedRow && parts[pickedRow]) ? picked : null}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
