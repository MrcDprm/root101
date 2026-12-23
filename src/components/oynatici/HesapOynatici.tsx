import type { SceneState } from '@root101/cekirdek';
import { Scene } from '@root101/cizim';
import { useInputBox } from '@root101/cekirdek/react';
import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import BaslikYapisi from '@/components/sahneler/BaslikYapisi.tsx';
import SinyalSahnesi from '@/components/sahneler/SinyalSahnesi.tsx';
import GrafikSahnesi, { LEGEND_IDS } from '@/components/sahneler/GrafikSahnesi.tsx';
import BitIzgarasi, { bitRows, borrowOf, diffOf, layoutOf, prefixOf } from '@/components/sahneler/BitIzgarasi.tsx';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { frameToScene, tableOf, terminals } from '@/lib/ag.ts';
import { HEADER_NARROW, HEADER_WIDE, headerCells } from '@/lib/baslik.ts';
import { calcEditTexts } from '@/i18n/hesap-deney.ts';
import { focusStep, type InputEdit } from '@/lib/hesap/duzenleme.ts';
import { buildTimeline, editsFor, generators, hasEdits, textKeyOf, type GeneratorId, type NumberField } from '@/lib/hesap/index.ts';
import { barOf, headerOf } from '@/lib/hesap/parcalama.ts';
import { calcText } from '@/lib/hesap/yazi.ts';
import { signalOf } from '@/lib/hesap/hatkodlama.ts';
import { SIGNAL_NARROW, SIGNAL_WIDE } from '@/lib/sinyal.ts';
import { chartOf } from '@/lib/hesap/tikaniklik.ts';
import { CHART_NARROW, CHART_WIDE } from '@/lib/grafik.ts';
import { tagScaleFor } from '@/lib/odak.ts';
import BilgiKarti from './BilgiKarti.tsx';
import Duzen, { extraTabs, type Tab, type TopicExtras } from './Duzen.tsx';
import GrafFormu from './GrafFormu.tsx';
import type { StepText } from './Kontroller.tsx';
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
  // Sahneden bir değişiklik yapılınca oynatıcı, değişikliğin ilgili olduğu adımdan oynar; kutudan hesaplatınca baştan başlar.
  const [resume, setResume] = useState<{ step: number; play: boolean } | null>(null);
  // Girdi en son sahneden mi değişti; kutudan hesaplatınca kişi girdiyi zaten kutuda görür.
  const [edited, setEdited] = useState(false);
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(built.timeline, { resume });
  const rootRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrow(rootRef);

  const lang = ui.lang === 'en' ? 'en' : 'tr';
  const steps: StepText[] = built.timeline.steps.map((s, i) => {
    const vars = varsOf(states[i] ?? {});
    const text = stepTexts[textKeyOf(s.id)];
    return { id: s.id, baslik: calcText(fill(text?.baslik ?? s.id, vars), lang), metin: calcText(fill(text?.metin ?? '', vars), lang) };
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
  const bar = barOf(frame);
  const [picked, setPicked] = useState<string | null>(null);
  // Seçimin yapıldığı adım; telefonda aynı parça başka bir adımda yeniden seçilince kart yeniden açılır.
  const [pickedStep, setPickedStep] = useState(-1);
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

  // Bit ızgarası: değiştirilebilen bir bite tıklanınca kart, o bitle yapılabilecek değişiklikleri gösterir.
  // Seçim bit:veri:3 gibi yazılır; satır o adımda görünmüyorsa kart kapanır.
  const rows = bitRows(frame);
  const editable = hasEdits(generator);
  const pickedBit = picked?.startsWith('bit:') ? picked.slice(4) : null;
  const pickedRowKey = pickedBit?.split(':')[0];
  const pickedBitRow = pickedBit ? rows.find((r) => r.key === pickedRowKey && r.opacity >= 0.5) : undefined;
  const bitEdits = pickedBit && pickedBitRow ? editsFor(generator, box.committed, pickedBit) : [];
  // Düğme metinleri değerleri olduğu gibi yazar; checksum'da harf | ya da @ olabilir, ayrıca işlenmez.
  const edit: Readonly<Record<string, string>> = calcEditTexts[lang];
  const rowName = (row: string) => rowLabels[row] ?? row;
  // IPv6 adresinde ızgaranın hücreleri onaltılık hanedir.
  const digits = 'unit' in config && config.unit === 'digit';
  // İncelemek ya da değiştirmek için bir parça seçen kişi için oynatma durur. Telefonda kart adım değişince kapanır;
  // aynı parça başka bir adımda yeniden seçilirse kart yeniden açılır.
  const chooseEditable = (id: string) => {
    const reopen = narrow && pickedStep !== player.step;
    dispatch({ type: 'pause' });
    setPickedStep(player.step);
    setPicked((s) => (s === id && !reopen ? null : id));
  };
  const bitSelection = editable
    ? {
        selected: pickedBitRow ? pickedBit : null,
        editable: (row: string, index: number) => editsFor(generator, box.committed, `${row}:${index}`).length > 0,
        name: (row: string, index: number, bit: string) => fill(digits ? ui.digitName : ui.bitName, { satir: rowName(row), n: index + 1, deger: bit }),
        onSelect: (row: string, index: number) => chooseEditable(`bit:${row}:${index}`),
      }
    : undefined;

  // Sahnenin değiştirilebilen parçaları: router'lı sahnede router'lar ve bağlantılar, sinyal sahnesinde bitler,
  // grafikte tur noktaları, başlık yapısında alanlar ve alttaki çubuğun parçaları. Seçim parca:link-uv, parca:bit-3,
  // parca:nokta-5 ya da parca:cubuk-veri gibi yazılır; başlık alanı, anlamını da gösteren kartıyla kendi adıyla seçilir.
  // Değişiklikler girdi başına bir kez hesaplanır; Dijkstra'da her seçenek yeni adımları kurar, her karede kurmak pahalı olurdu.
  const sceneEdits = useMemo(() => {
    if (!editable) return {};
    const scene = built.scene;
    const last = states.at(-1) ?? {};
    const sig = signalOf(last);
    const ch = chartOf(last);
    const ids = scene
      ? [...scene.devices.map((d) => d.id), ...scene.cables.map((c) => c.id)]
      : sig
        ? [...sig.bits].map((_, i) => `bit-${i}`)
        : ch
          ? ch.rounds.map((r) => `nokta-${r.round}`)
          : [
              ...new Set(
                states.flatMap((s) => {
                  const h = headerOf(s);
                  const b = barOf(s);
                  return [...(h ? headerCells(h.frame, 0).map((c) => c.id) : []), ...(b ? b.parts.flatMap((p) => (p.id ? [`cubuk-${p.id}`] : [])) : [])];
                }),
              ),
            ];
    return Object.fromEntries(ids.map((id) => [id, editsFor(generator, box.committed, id)]).filter(([, e]) => e.length > 0)) as Record<string, InputEdit[]>;
  }, [editable, built.scene, states, generator, box.committed]);
  // Grafikte henüz çizilmemiş turun, çubukta o adımda olmayan parçanın kartı açık kalmaz.
  const shownPart = (id: string) =>
    id.startsWith('nokta-')
      ? !!chart && Number(id.slice(6)) <= chart.shown + 0.001
      : id.startsWith('cubuk-')
        ? !!bar && bar.parts.some((p) => `cubuk-${p.id}` === id)
        : true;
  const pickedScenePart = picked?.startsWith('parca:') && sceneEdits[picked.slice(6)] && shownPart(picked.slice(6)) ? picked.slice(6) : null;
  const shownScene = built.scene ? frameToScene(built.scene, frame) : null;
  const sceneName = (id: string): string => {
    if (id.startsWith('bit-')) {
      const i = Number(id.slice(4));
      return fill(ui.bitName, { satir: rowName('bitler'), n: i + 1, deger: signal?.bits[i] ?? '' });
    }
    if (id.startsWith('nokta-')) {
      const n = Number(id.slice(6));
      return fill(ui.roundName, { n, cwnd: chart?.rounds[n - 1]?.cwnd ?? '' });
    }
    if (id.startsWith('cubuk-')) {
      const key = id.slice(6);
      const part = bar?.parts.find((p) => p.id === key);
      const names: Record<string, string> = { veri: ui.barData, dolgu: ui.barPadding, fcs: ui.barFcs, yuk: ui.barPayload, butun: ui.barWhole };
      const ad = key.startsWith('parca-') ? fill(ui.barFragment, { k: key.slice(6) }) : (names[key] ?? key);
      return fill(ui.barPart, { ad, n: part ? part.to - part.from : '' });
    }
    const cable = shownScene?.cables.find((c) => c.id === id);
    if (!cable) return fill(ui.routerName, { n: id });
    const cost = shownScene?.tags.find((t) => t.id === `maliyet-${id.slice(5)}`)?.name ?? '';
    return fill(ui.linkName, { a: cable.from, b: cable.to, maliyet: cost });
  };
  const sceneSelection =
    Object.keys(sceneEdits).length > 0 && built.scene
      ? {
          selected: pickedScenePart,
          names: Object.fromEntries(Object.keys(sceneEdits).map((id) => [id, sceneName(id)])),
          onSelect: (id: string) => chooseEditable(`parca:${id}`),
        }
      : undefined;
  const editButtons = (edits: readonly InputEdit[]) => (
    <div className="deney" role="group" aria-label={ui.labTry}>
      <div className="deney-secenekler">
        {edits.map((e) => (
          <button key={e.input} type="button" className="deney-dugme birincil" onClick={() => applyEdit(e)}>
            {fill(edit[e.label.key] ?? e.label.key, e.label.vars ?? {})}
          </button>
        ))}
      </div>
    </div>
  );
  const applyEdit = (e: InputEdit) => {
    if (!box.apply(e.input)) return;
    const next = buildTimeline(generator, e.input);
    setResume({ step: next.ok ? focusStep(next.timeline.steps.map((s) => s.id), e.focus) : 0, play: true });
    setEdited(true);
    setPicked(null);
  };
  const backToFirst = () => {
    box.apply(input);
    setResume({ step: 0, play: false });
    setEdited(false);
    setPicked(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setResume(null);
    setEdited(false);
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
        bar={bar}
        layout={narrow ? HEADER_NARROW : HEADER_WIDE}
        title={title}
        dataLabel={fill((bar?.caption && rowLabels[bar.caption]) || ui.dataBytes, { n: bar?.total ?? 0 })}
        changedLabel={ui.changedField}
        selection={{
          selected: pickedCell ? pickedCell.id : pickedScenePart,
          names: {
            ...Object.fromEntries(cells.map((c) => [c.id, `${c.name} ${c.value}`])),
            ...Object.fromEntries(Object.keys(sceneEdits).filter((id) => id.startsWith('cubuk-') && shownPart(id)).map((id) => [id, sceneName(id)])),
          },
          onSelect: (id: string) =>
            id.startsWith('cubuk-') ? chooseEditable(`parca:${id}`) : sceneEdits[id] ? chooseEditable(id) : setPicked((s) => (s === id ? null : id)),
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
          selected: pickedPart ? picked : pickedScenePart,
          names: { ...chartNames, ...Object.fromEntries(Object.keys(sceneEdits).map((id) => [id, sceneName(id)])) },
          onSelect: (id: string) => (sceneEdits[id] ? chooseEditable(`parca:${id}`) : setPicked((s) => (s === id ? null : id))),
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
          selected: pickedRow ? `satir-${pickedRow}` : pickedScenePart,
          names: {
            ...Object.fromEntries(Object.keys(parts).map((k) => [`satir-${k}`, rowLabels[k] ?? k])),
            ...Object.fromEntries(Object.keys(sceneEdits).map((id) => [id, sceneName(id)])),
          },
          onSelect: (id: string) => (sceneEdits[id] ? chooseEditable(`parca:${id}`) : setPicked((s) => (s === id ? null : id))),
        }}
      />
    </div>
  ) : built.scene ? (
    <div className="sahne">
      {/* Telefonda sahnenin tamamı görünür; etiketler okunur kalsın diye büyür. */}
      <Scene spec={shownScene ?? built.scene} title={title} tagScale={narrow ? tagScaleFor(built.scene.width) : 1} selection={sceneSelection} />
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
        selection={bitSelection}
      />
      {range && (
        <p className="aralik" style={typeof range.opacity === 'number' ? { opacity: range.opacity } : undefined}>
          <span>{ui.usableRange}</span> <strong className="mono">{String(range.first)}</strong> –{' '}
          <strong className="mono">{String(range.last)}</strong>, {fill(ui.addressCount, { n: String(range.count) })}
        </p>
      )}
    </div>
  );

  // Seçilen parçanın kartı; seçim yoksa sahnenin türüne göre ipucu.
  const close = () => setPicked(null);
  const cardNode = pickedBit && pickedBitRow ? (
    <BilgiKarti
      content={{ kind: 'device', title: fill(digits ? ui.digitCard : ui.bitCard, { satir: rowName(pickedBitRow.key), n: Number(pickedBit.split(':')[1]) + 1 }), text: ui.editText }}
      ui={ui}
      onClose={close}
      controls={editButtons(bitEdits)}
    />
  ) : pickedScenePart ? (
    <BilgiKarti
      content={{
        kind: 'device',
        // Sinyal sahnesindeki bitin kartı, bit ızgarasındaki gibi değeri yazmadan adlandırılır.
        title: pickedScenePart.startsWith('bit-') ? fill(ui.bitCard, { satir: rowName('bitler'), n: Number(pickedScenePart.slice(4)) + 1 }) : sceneName(pickedScenePart),
        text: ui.editText,
      }}
      ui={ui}
      onClose={close}
      controls={editButtons(sceneEdits[pickedScenePart] ?? [])}
    />
  ) : pickedCell ? (
    <BilgiKarti
      content={{ kind: 'device', title: pickedCell.name, text: ui.lang === 'en' ? pickedCell.en : pickedCell.tr }}
      ui={ui}
      onClose={close}
      controls={sceneEdits[pickedCell.id] ? editButtons(sceneEdits[pickedCell.id] ?? []) : undefined}
    />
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
  ) : sceneSelection ? (
    <p className="ipucu secim-ipucu">{Object.keys(sceneEdits).some((id) => !id.startsWith('link-')) ? ui.graphHint : ui.linkHint}</p>
  ) : editable ? (
    <p className="ipucu secim-ipucu">{digits ? ui.digitHint : ui.bitHint}</p>
  ) : null;
  // Sahneden yapılan değişiklikten sonra adım kartının altında yeni girdi ve ilk girdiye dönüş düğmesi durur.
  const notice =
    edited && box.committed !== input.trim() ? (
      <p className="deney-notu">
        <span>{fill(ui.inputChanged, { girdi: box.committed })}</span>
        <button type="button" className="deney-dugme" onClick={backToFirst}>
          {ui.inputBack}
        </button>
      </p>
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
                <p className="mono">{calcText(String(formula.text), lang)}</p>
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
      notice={notice}
      step={current}
      player={player}
      dispatch={dispatch}
      steps={steps}
      heading={extras.heading}
      selectedId={pickedCell || pickedPart || (pickedRow && parts[pickedRow]) || (pickedBit && pickedBitRow) || pickedScenePart ? picked : null}
      selectKey={pickedStep}
      onDismissCard={close}
      stepIndex={player.step}
      focusKey={`${player.step}-${player.progress > 0.5 ? 1 : 0}`}
      tabs={tabs}
      ui={ui}
    />
  );
}
