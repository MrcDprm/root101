import { useState } from 'react';
import type { UiStrings } from '@/i18n/ui.ts';

interface Props {
  readonly soru: string;
  readonly adimlar: readonly string[];
  readonly cevap: string;
  readonly ui: UiStrings;
}

// Çözüm adım adım açılır; öğrenci her adımda bir sonrakini kendisi düşünmeye zaman bulur.
export default function CozumluSoru({ soru, adimlar, cevap, ui }: Props) {
  const [shown, setShown] = useState(0);
  const done = shown > adimlar.length;

  return (
    <div className="cozumlu">
      <p className="soru">{soru}</p>
      <ol className="cozum" aria-live="polite">
        {adimlar.slice(0, shown).map((a, i) => (
          <li key={i}>{a}</li>
        ))}
      </ol>
      {done && (
        <p className="cevap">
          <strong>{ui.answer}:</strong> {cevap}
        </p>
      )}
      <div className="satir">
        {!done && (
          <button type="button" onClick={() => setShown(shown + 1)}>
            {shown < adimlar.length ? ui.showNextStep : ui.showAnswer}
          </button>
        )}
        {shown > 0 && (
          <button type="button" className="ikincil" onClick={() => setShown(0)}>
            {ui.restart}
          </button>
        )}
      </div>
    </div>
  );
}
