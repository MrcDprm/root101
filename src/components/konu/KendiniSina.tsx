import { useId, useState } from 'react';
import { fill, type UiStrings } from '@/i18n/ui.ts';

export interface QuizQuestion {
  readonly soru: string;
  readonly secenekler: readonly string[];
  readonly dogru: number;
  readonly aciklama: string;
}

function Soru({ q, index, ui }: { q: QuizQuestion; index: number; ui: UiStrings }) {
  const id = useId();
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState(false);

  const check = () => {
    if (choice === null) {
      setError(true);
      return;
    }
    setChecked(true);
  };

  const correct = checked && choice === q.dogru;
  return (
    <fieldset className="soru-kart">
      <legend>
        {index + 1}. {q.soru}
      </legend>
      {q.secenekler.map((s, i) => (
        <label key={i} className="secenek">
          <input
            type="radio"
            name={id}
            checked={choice === i}
            onChange={() => {
              setChoice(i);
              setChecked(false);
              setError(false);
            }}
          />
          <span>{s}</span>
        </label>
      ))}
      <div className="satir">
        <button type="button" onClick={check}>
          {ui.check}
        </button>
        {error && (
          <span className="hata" role="alert">
            {ui.chooseFirst}
          </span>
        )}
      </div>
      {checked && (
        <div className={correct ? 'sonuc dogru' : 'sonuc yanlis'} role="status">
          <strong>{correct ? ui.correct : fill(ui.wrong, { answer: q.secenekler[q.dogru] ?? '' })}</strong> {q.aciklama}
        </div>
      )}
    </fieldset>
  );
}

export default function KendiniSina({ sorular, ui }: { sorular: readonly QuizQuestion[]; ui: UiStrings }) {
  return (
    <div className="sinav">
      {sorular.map((q, i) => (
        <Soru key={i} q={q} index={i} ui={ui} />
      ))}
    </div>
  );
}
