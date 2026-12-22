import { describe, expect, it } from 'vitest';
import { LANGS, readLesson } from './bellek-ortak.ts';

const UNIT = '20-saldirilar-savunma';
const FOLDERS = ['zararli-yazilim', 'fidye-yazilimi', 'sosyal-muhendislik', 'tampon-tasmasi', 'web-zafiyetleri', 'olay-mudahalesi'];

describe('Saldırılar ve savunma ünitesi', () => {
  it('doğru cevapların sırası konudan konuya değişir; iki dilde aynıdır', () => {
    const orders = FOLDERS.map((f) => {
      const { front } = readLesson(f, UNIT, 'guvenlik');
      const [tr, en] = LANGS.map((l) => front[l].sorular.map((q) => q.dogru).join(','));
      expect(en, f).toBe(tr);
      return tr;
    });
    // Aynı sıra iki konuda tekrar etmez; öğrenci önceki konudan sırayı ezberleyemez.
    expect(new Set(orders).size).toBe(FOLDERS.length);
  });
});
