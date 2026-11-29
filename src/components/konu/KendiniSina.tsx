import { useQuizQuestion } from '@root101/cekirdek/react';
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
  const { choice, missingChoice, result, choose, check } = useQuizQuestion(q.dogru);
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
            onChange={() => choose(i)}
          />
          <span>{s}</span>
        </label>
      ))}
      <div className="satir">
        <button type="button" onClick={check}>
          {ui.check}
        </button>
        {missingChoice && (
          <span className="hata" role="alert">
            {ui.chooseFirst}
          </span>
        )}
      </div>
      {result && (
        <div className={result === 'correct' ? 'sonuc dogru' : 'sonuc yanlis'} role="status">
          <strong>{result === 'correct' ? ui.correct : fill(ui.wrong, { answer: q.secenekler[q.dogru] ?? '' })}</strong> {q.aciklama}
        </div>
      )}
    </fieldset>
  );
}

// Sorular tek tek gösterilir, gezgin üstte durur; diğer sorular gizli kalır ki önceki soruya dönülünce cevap kaybolmasın.
export default function KendiniSina({ sorular, ui }: { sorular: readonly QuizQuestion[]; ui: UiStrings }) {
  const [index, setIndex] = useState(0);
  return (
    <div className="sinav">
      {sorular.length > 1 && (
        <div className="soru-gezgini">
          <button type="button" onClick={() => setIndex((i) => i - 1)} disabled={index === 0}>
            ← {ui.previousQuestion}
          </button>
          <span>{fill(ui.questionOf, { n: index + 1, total: sorular.length })}</span>
          <button type="button" onClick={() => setIndex((i) => i + 1)} disabled={index === sorular.length - 1}>
            {ui.nextQuestion} →
          </button>
        </div>
      )}
      {sorular.map((q, i) => (
        <div key={i} hidden={i !== index}>
          <Soru q={q} index={i} ui={ui} />
        </div>
      ))}
    </div>
  );
}
