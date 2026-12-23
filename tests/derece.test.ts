import { describe, expect, it } from 'vitest';
import { dereceLabTexts } from '../src/i18n/derece-deney.ts';
import { raporlamaSceneTexts } from '../src/i18n/raporlama-sahne.ts';
import { ALL_PARAMS, BASE, baseOf, dereceDef, envOf, envScore, FINDINGS, frame, KINDS, LESSON_STAGES, orderOf, type Params } from '../src/lib/derece.ts';
import { frameTexts, memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '24-raporlama';
const COURSE = 'sizma';
memTopicTests({
  name: 'Risk derecelendirme',
  folder: 'risk-derecelendirme',
  unit: UNIT,
  course: COURSE,
  scene: raporlamaSceneTexts,
  def: dereceDef,
  texts: dereceLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => KINDS.length,
  answers: {
    tr: ['hangi ortamda', 'Gerçek verisi', 'müşteri birlikte', 'adıyla kaydedilir'],
    en: ['Which environment', 'holds real data', 'client together', 'recorded with the name'],
  },
});

const P = (sunucu: Params['sunucu'], veri: Params['veri']): Params => ({ sunucu, veri });

describe('Risk derecelendirme değerleri', () => {
  it('temel ve çevresel puanlar elle hesaplanan değerlerde', () => {
    expect(FINDINGS.map(baseOf)).toEqual([9.8, 6.5, 3.1]);
    // Sunucu, komşu ağ ve düşük gereksinim: 1 - 0,72 üzeri 3 = 0,6268; 4,024 + 2,835 = 6,859, yukarı 6,9.
    expect(envOf(P('yalitik', 'gercek'), 'sunucu')).toBe(6.9);
    // Fatura, yüksek gizlilik: 0,56 çarpı 1,5 = 0,84; 5,393 + 2,835 = 8,228, yukarı 8,3. Düşükte 0,28; 4,633, yukarı 4,7.
    expect(envOf(P('canli', 'gercek'), 'fatura')).toBe(8.3);
    expect(envOf(P('canli', 'deneme'), 'fatura')).toBe(4.7);
    // Orta gereksinim temel puanı değiştirmez.
    for (const x of FINDINGS) expect(envScore(BASE[x], 'M')).toBe(baseOf(x));
  });

  it('sıra yalnız yalıtık sunucu ve gerçek fatura verisinde değişir', () => {
    expect(ALL_PARAMS.map((p) => orderOf(p)[0])).toEqual(['sunucu', 'sunucu', 'fatura', 'sunucu']);
    for (const p of ALL_PARAMS) expect(orderOf(p).at(-1)).toBe('baslik');
  });

  it('başlangıç yazısı rapor okumaktan değil puanlamadan söz eder', () => {
    expect(frame({ id: 'x', show: 'hazir', p: P('canli', 'gercek') }, 1).event).toEqual({ key: 'derece.basla' });
  });

  it('tablodaki ve çubuktaki puan aynıdır; Türkçede virgülle yazılır', () => {
    for (const p of ALL_PARAMS) {
      const f = frame({ id: 'x', show: 'calisma', p }, 1);
      expect(f.memory.rows.map((r) => r.cells[0]!.text)).toEqual(orderOf(p).map((x) => f.mmu.rows[FINDINGS.indexOf(x)]![2]));
      expect(frameTexts(f, 'tr', raporlamaSceneTexts).filter((t) => /\d\.\d/.test(t))).toEqual([]);
      // Puanlanmayan bulgunun çevresel puanı tabloda yazmaz.
      expect(frame({ id: 'x', show: 'calisma', p }, 2 / 5).mmu.rows.map((r) => r[2] === '-')).toEqual([false, true, true]);
    }
  });

  it('adım metinleri ve çözümlü soru hesapla uyumlu', () => {
    const { front } = readLesson('risk-derecelendirme', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of FINDINGS) expect(a.kurulum!.metin).toMatch(num(baseOf(x), lang));
      expect(a.canli!.metin).toMatch(num(envOf(P('canli', 'gercek'), 'fatura'), lang));
      expect(a.yalitik!.metin).toMatch(num(envOf(P('yalitik', 'gercek'), 'sunucu'), lang));
      expect(a.deneme!.metin).toMatch(num(envOf(P('yalitik', 'deneme'), 'fatura'), lang));
      const { soru, adimlar, cevap } = front[lang].cozumluSoru;
      for (const n of [7, 30, 90, 3, 8, 14, 2, 5]) expect(soru).toMatch(num(n));
      for (const n of [3 - 2, 8 + 5, 14 + 2 - 5, 3 - 2 + 8 + 5]) expect(adimlar.join(' ')).toMatch(num(n));
      for (const n of [3 - 2 + 8 + 5, 3 + 8 + 14]) expect(cevap).toMatch(num(n));
    }
  });
});
