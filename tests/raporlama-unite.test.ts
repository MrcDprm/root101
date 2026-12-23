import { describe, expect, it } from 'vitest';
import { topics } from '../icerik/index.ts';
import { catalogTopics, COURSE_UNITS, courseOfUnit } from '../icerik/katalog.ts';
import { LANGS, readLesson } from './bellek-ortak.ts';

const UNIT = '24-raporlama';
const FOLDERS = ['bulgu-yazimi', 'risk-derecelendirme', 'rapor-yapisi'];

describe('Raporlama ünitesi', () => {
  it('doğru cevapların sırası konudan konuya değişir; iki dilde aynıdır', () => {
    const orders = FOLDERS.map((f) => {
      const { front } = readLesson(f, UNIT, 'sizma');
      const [tr, en] = LANGS.map((l) => front[l].sorular.map((q) => q.dogru).join(','));
      expect(en, f).toBe(tr);
      return tr;
    });
    // Aynı sıra iki konuda tekrar etmez; öğrenci önceki konudan sırayı ezberleyemez.
    expect(new Set(orders).size).toBe(FOLDERS.length);
  });

  it('yol haritası tamam: katalogdaki her konu yazılmış, her ünite bir derse ait', () => {
    const written = new Set(topics.map((t) => t.slug));
    expect(catalogTopics.map((t) => t.slug).filter((s) => !written.has(s))).toEqual([]);
    expect(written.size).toBe(catalogTopics.length);
    const units = new Set(catalogTopics.map((t) => t.unit.slug)).size;
    expect(COURSE_UNITS.sizma[1]).toBe(units);
    for (let n = 1; n <= units; n++) expect(courseOfUnit(n)).toBeDefined();
  });

  it('ilgili ve ön koşul bağlantıları yalnız var olan konulara gider', () => {
    const slugs = new Set<string>(topics.map((t) => t.slug));
    const lost = topics.flatMap((t) => [...(t.requires ?? []), ...(t.related ?? [])].filter((s) => !slugs.has(s)).map((s) => `${t.slug} -> ${s}`));
    expect(lost).toEqual([]);
  });
});
