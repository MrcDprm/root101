// Kendini sına sorularının ve çözümlü sorunun mantığı. Görünüşü her site kendisi çizer.

// Çoktan seçmeli bir sorunun durumu: seçilen şık, kontrol edildi mi, seçmeden kontrol mü istendi.
export interface QuizState {
  readonly choice: number | null;
  readonly checked: boolean;
  readonly missingChoice: boolean;
}

export type QuizAction = { readonly type: 'choose'; readonly choice: number } | { readonly type: 'check' };

export const initialQuiz = (): QuizState => ({ choice: null, checked: false, missingChoice: false });

export function quizReducer(s: QuizState, a: QuizAction): QuizState {
  switch (a.type) {
    // Şık değişince önceki sonuç ve uyarı kalkar; öğrenci yeniden kontrol eder.
    case 'choose':
      return { choice: a.choice, checked: false, missingChoice: false };
    case 'check':
      return s.choice === null ? { ...s, missingChoice: true } : { ...s, checked: true, missingChoice: false };
  }
}

// Sonuç yalnızca kontrol edildikten sonra bellidir.
export const quizResult = (s: QuizState, correct: number): 'correct' | 'wrong' | null =>
  s.checked ? (s.choice === correct ? 'correct' : 'wrong') : null;

// Çözümlü soru: çözüm adım adım açılır, son adımdan sonra cevap gelir.
// shown, açılmış çözüm adımı sayısıdır; adım sayısından büyükse cevap da açılmıştır.
export interface WorkedView {
  readonly shown: number;
  readonly answerShown: boolean;
  // Sıradaki düğme ne açar: bir sonraki adımı, cevabı ya da hiçbir şeyi.
  readonly next: 'step' | 'answer' | null;
}

export function workedView(shown: number, stepCount: number): WorkedView {
  const n = Math.max(0, Math.min(shown, stepCount + 1));
  return { shown: Math.min(n, stepCount), answerShown: n > stepCount, next: n < stepCount ? 'step' : n === stepCount ? 'answer' : null };
}
