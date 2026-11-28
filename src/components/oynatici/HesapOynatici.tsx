import type { SceneState } from '@root101/cekirdek';
import { useId, useMemo, useState, type FormEvent } from 'react';
import BitIzgarasi, { bitRows, prefixOf } from '@/components/sahneler/BitIzgarasi.tsx';
import { fill, type UiStrings } from '@/i18n/ui.ts';
import { terminals } from '@/lib/ag.ts';
import { buildTimeline, type GeneratorId } from '@/lib/hesap/index.ts';
import Kontroller, { type StepText } from './Kontroller.tsx';
import TerminalPaneli from './TerminalPaneli.tsx';
import { useStepPlayer } from './usePlayer.ts';

interface Props {
  readonly generator: GeneratorId;
  readonly input: string;
  // Üreticinin verebileceği bütün adımların metinleri; {ag} gibi yerler hesaplanan değerlerle doldurulur.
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

  const timeline = useMemo(() => {
    const built = buildTimeline(generator, committed);
    if (!built.ok) throw new Error(`Örnek girdi geçersiz: ${committed}`);
    return built.timeline;
  }, [generator, committed]);
  const { states, player, dispatch, frame, onKeyDown } = useStepPlayer(timeline);

  const finalVars = varsOf(states[states.length - 1] ?? {});
  const steps: StepText[] = timeline.steps.map((s) => ({
    id: s.id,
    baslik: fill(stepTexts[s.id]?.baslik ?? s.id, finalVars),
    metin: fill(stepTexts[s.id]?.metin ?? '', finalVars),
  }));
  const current = steps[player.step];
  const range = Object.values(frame).find((e) => e.kind === 'range');
  const formula = Object.values(frame).find((e) => e.kind === 'formula');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const built = buildTimeline(generator, draft);
    if (!built.ok) {
      setError(errors[built.error] ?? built.error);
      return;
    }
    setError(null);
    setCommitted(draft.trim());
  };

  return (
    <section className="oynatici hesap" tabIndex={0} onKeyDown={onKeyDown} aria-label={title}>
      <form className="deneme" onSubmit={submit} noValidate>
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
        {error ? (
          <p className="hata" id={errorId} role="alert">
            {error}
          </p>
        ) : (
          <p className="ipucu">{inputHint}</p>
        )}
      </form>

      <div className="sahne bit-sahne">
        <BitIzgarasi rows={bitRows(frame)} prefix={prefixOf(frame)} labels={rowLabels} netLabel={ui.networkPart} hostLabel={ui.hostPart} />
        {range && (
          <p className="aralik" style={typeof range.opacity === 'number' ? { opacity: range.opacity } : undefined}>
            <span>{ui.usableRange}</span> <strong className="mono">{String(range.first)}</strong> – <strong className="mono">{String(range.last)}</strong>
            , {fill(ui.addressCount, { n: String(range.count) })}
          </p>
        )}
      </div>

      <div className="aciklama" aria-live="polite">
        <h2>{current?.baslik}</h2>
        <p>{current?.metin}</p>
      </div>

      <Kontroller player={player} dispatch={dispatch} steps={steps} ui={ui} />

      <div className="paneller">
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
