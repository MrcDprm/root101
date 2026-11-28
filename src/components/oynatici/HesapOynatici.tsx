import type { SceneState } from '@root101/cekirdek';
import { Scene } from '@root101/cizim';
import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import BitIzgarasi, { bitRows, prefixOf } from '@/components/sahneler/BitIzgarasi.tsx';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { frameToScene, tableOf, terminals } from '@/lib/ag.ts';
import { buildTimeline, generators, textKeyOf, type GeneratorId } from '@/lib/hesap/index.ts';
import { tagScaleFor } from '@/lib/odak.ts';
import GrafFormu from './GrafFormu.tsx';
import Kontroller, { type StepText } from './Kontroller.tsx';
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
  readonly errors: Readonly<Record<string, string>>;
  readonly ui: UiStrings;
  readonly title: string;
}

const varsOf = (frame: SceneState): Record<string, string | number> => {
  const v = Object.values(frame).find((e) => e.kind === 'vars') ?? {};
  return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'kind' && k !== 'opacity')) as Record<string, string | number>;
};

// Adımları algoritmanın ürettiği konuların oynatıcısı. Kullanıcı girdiyi değiştirip yeniden hesaplatabilir.
export default function HesapOynatici({ generator, input, stepTexts, rowLabels, inputLabel, inputHint, errors, ui, title }: Props) {
  const inputId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState(input);
  const [committed, setCommitted] = useState(input);
  const [error, setError] = useState<string | null>(null);

  const built = useMemo(() => {
    const result = buildTimeline(generator, committed);
    if (!result.ok) throw new Error(`Örnek girdi geçersiz: ${committed}`);
    return result;
  }, [generator, committed]);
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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const result = buildTimeline(generator, draft);
    if (!result.ok) {
      setError(errors[result.error] ?? result.error);
      return;
    }
    setError(null);
    setCommitted(draft.trim());
  };

  const form = generators[generator].form;
  const formEl = (
    <form className="deneme" onSubmit={submit} noValidate aria-describedby={error ? errorId : undefined}>
      {form === 'text' ? (
        <>
          <label htmlFor={inputId}>{inputLabel}</label>
          <div className="satir">
            <input
              id={inputId}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            <button type="submit">{ui.calculate}</button>
          </div>
        </>
      ) : (
        <>
          <GrafFormu
            value={draft}
            onChange={(next) => {
              setDraft(next);
              setError(null);
            }}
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

  return (
    <section ref={rootRef} className={narrow ? 'oynatici hesap dar' : 'oynatici hesap'} tabIndex={0} onKeyDown={onKeyDown} aria-label={title}>
      {form === 'graph' ? (
        // On kutuluk form sahneyi aşağı itmesin diye kapalı başlar; açınca maliyetler ve kaynak değiştirilir.
        <details className="deneme-ac" open={!!error || undefined}>
          <summary>{ui.editGraph}</summary>
          {formEl}
        </details>
      ) : (
        formEl
      )}

      {built.scene ? (
        <div className="sahne">
          {/* Telefonda sahnenin tamamı görünür; etiketler okunur kalsın diye büyür. */}
          <Scene spec={frameToScene(built.scene, frame)} title={title} tagScale={narrow ? tagScaleFor(built.scene.width) : 1} />
        </div>
      ) : (
        <div className="sahne bit-sahne">
          <BitIzgarasi rows={bitRows(frame)} prefix={prefixOf(frame)} labels={rowLabels} netLabel={ui.networkPart} hostLabel={ui.hostPart} />
          {range && (
            <p className="aralik" style={typeof range.opacity === 'number' ? { opacity: range.opacity } : undefined}>
              <span>{ui.usableRange}</span> <strong className="mono">{String(range.first)}</strong> –{' '}
              <strong className="mono">{String(range.last)}</strong>, {fill(ui.addressCount, { n: String(range.count) })}
            </p>
          )}
        </div>
      )}

      <div className="aciklama" aria-live="polite">
        <h2>{current?.baslik}</h2>
        <p>{current?.metin}</p>
      </div>

      <Kontroller player={player} dispatch={dispatch} steps={steps} ui={ui} />

      <div className="paneller">
        {table && (
          <div className="panel tablo-paneli">
            <h3>{ui.algorithmTable}</h3>
            {/* Telefonda tablo yana kayar; klavyeyle de kaydırılabilsin diye odaklanabilir bir bölgedir. */}
            <div className="kaydirma" tabIndex={0} role="region" aria-label={ui.algorithmTable}>
              <table>
                <thead>
                  <tr>
                    {table.header.map((h, i) => (
                      <th key={i} scope="col">
                        {i === 0 ? ui.stepColumn : h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((r, i) => (
                    <tr key={i} className={i === table.rows.length - 1 ? 'son' : undefined}>
                      {r.map((c, j) => (
                        <td key={j} className="mono">
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {formula && (
          <div className="panel formul">
            <h3>{ui.formula}</h3>
            <p className="mono">{String(formula.text)}</p>
          </div>
        )}
        {terminals(frame).map((t) => (
          <TerminalPaneli key={t.id} term={t} ui={ui} />
        ))}
      </div>
      <p className="ipucu klavye">{ui.keyboardHint}</p>
    </section>
  );
}
