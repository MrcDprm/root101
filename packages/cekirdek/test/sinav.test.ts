import { describe, expect, it } from 'vitest';
import { initialQuiz, keyAction, outOfView, quizReducer, quizResult, rectPolygon, translationDiff, workedView } from '../src/index.ts';

describe('quizReducer', () => {
  it('şık seçilmeden kontrol edilirse uyarır, sonuç vermez', () => {
    const s = quizReducer(initialQuiz(), { type: 'check' });
    expect(s.missingChoice).toBe(true);
    expect(quizResult(s, 1)).toBeNull();
  });

  it('doğru ve yanlış şıkkı ayırır; şık değişince sonuç kalkar', () => {
    const wrong = quizReducer(quizReducer(initialQuiz(), { type: 'choose', choice: 0 }), { type: 'check' });
    expect(quizResult(wrong, 1)).toBe('wrong');
    const changed = quizReducer(wrong, { type: 'choose', choice: 1 });
    expect(quizResult(changed, 1)).toBeNull();
    expect(quizResult(quizReducer(changed, { type: 'check' }), 1)).toBe('correct');
  });
});

describe('workedView', () => {
  it('önce adımlar, sonra cevap açılır; fazlası cevapta kalır', () => {
    expect(workedView(0, 2)).toEqual({ shown: 0, answerShown: false, next: 'step' });
    expect(workedView(2, 2)).toEqual({ shown: 2, answerShown: false, next: 'answer' });
    expect(workedView(3, 2)).toEqual({ shown: 2, answerShown: true, next: null });
    expect(workedView(9, 2)).toEqual(workedView(3, 2));
    expect(workedView(-1, 2)).toEqual(workedView(0, 2));
  });
});

describe('keyAction', () => {
  it('oklar ve boşluk kısayoldur, diğer tuşlar değil', () => {
    expect(keyAction('ArrowRight')).toEqual({ type: 'next' });
    expect(keyAction('ArrowLeft')).toEqual({ type: 'prev' });
    expect(keyAction(' ')).toEqual({ type: 'toggle' });
    expect(keyAction('Enter')).toBeNull();
  });
});

describe('outOfView', () => {
  it('görüntü alanından taşan şekilleri verir', () => {
    const shapes = [
      { id: 'ic', parts: [rectPolygon({ x: 10, y: 10, width: 20, height: 20 })] },
      { id: 'tasan', parts: [rectPolygon({ x: 90, y: 10, width: 20, height: 20 })] },
    ];
    expect(outOfView(shapes, 100, 100)).toEqual(['tasan']);
  });
});

describe('translationDiff', () => {
  const tr = { baslik: 'ARP', sure: 8, sorular: [{ soru: 'Ne?', secenekler: ['a', 'b'], dogru: 1 }], cihazlar: { a: { ad: 'A' } } };

  it('yapısı aynı çeviride fark bulmaz', () => {
    const en = { baslik: 'ARP', sure: 8, sorular: [{ soru: 'What?', secenekler: ['x', 'y'], dogru: 1 }], cihazlar: { a: { ad: 'A' } } };
    expect(translationDiff(tr, en)).toEqual([]);
  });

  it('eksik anahtarı, fazla anahtarı, liste farkını, değişen sayıyı ve boş metni bulur', () => {
    const en = { baslik: ' ', sure: 9, sorular: [{ soru: 'What?', secenekler: ['x'], dogru: 0 }], cihazlar: { b: { ad: 'B' } } };
    expect(translationDiff(tr, en)).toEqual([
      '/baslik: çeviri boş',
      '/sure: değer farklı, 8 ve 9',
      '/sorular/0/secenekler: liste uzunluğu farklı, 2 ve 1',
      '/sorular/0/dogru: değer farklı, 1 ve 0',
      '/cihazlar/a: çeviride yok',
      '/cihazlar/b: ana dilde yok',
    ]);
  });

  it('tür farkını bildirir', () => {
    expect(translationDiff({ a: [1] }, { a: { 0: 1 } })).toEqual(['/a: tür farklı, array ve object']);
  });
});
