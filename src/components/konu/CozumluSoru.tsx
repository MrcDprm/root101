import { useWorkedSolution } from '@root101/cekirdek/react';
import type { UiStrings } from '@/i18n/ui.ts';

interface Props {
  readonly soru: string;
  readonly adimlar: readonly string[];
  readonly cevap: string;
  readonly ui: UiStrings;
}

// Çözüm adım adım açılır; öğrenci her adımda bir sonrakini kendisi düşünmeye zaman bulur.
export default function CozumluSoru({ soru, adimlar, cevap, ui }: Props) {
  const { shown, answerShown, next, reveal, restart } = useWorkedSolution(adimlar.length);

  return (
    <div className="cozumlu">
      <p className="soru">{soru}</p>
      <ol className="cozum" aria-live="polite">
        {adimlar.slice(0, shown).map((a, i) => (
          <li key={i}>{a}</li>
        ))}
      </ol>
      {answerShown && (
        <p className="cevap">
          <strong>{ui.answer}:</strong> {cevap}
        </p>
      )}
      <div className="satir">
        {next && (
          <button type="button" onClick={reveal}>
            {next === 'step' ? ui.showNextStep : ui.showAnswer}
          </button>
        )}
        {shown > 0 && (
          <button type="button" className="ikincil" onClick={restart}>
            {ui.restart}
          </button>
        )}
      </div>
    </div>
  );
}
