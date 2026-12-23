import { describe, expect, it } from 'vitest';
import { somuruSceneTexts } from '../src/i18n/somuru-sahne.ts';
import { webTestLabTexts } from '../src/i18n/webtest-deney.ts';
import { ALL_PARAMS, changed, frame, INVOICES, isOpen, KINDS, LESSON_STAGES, normal, outcomeOf, PRICE, serve, USER, webTestDef, type Params } from '../src/lib/webtest.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '23-somuru';
const COURSE = 'sizma';
memTopicTests({
  name: 'Web uygulama testi',
  folder: 'web-uygulama-testi',
  unit: UNIT,
  course: COURSE,
  scene: somuruSceneTexts,
  def: webTestDef,
  texts: webTestLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => KINDS.length,
  answers: {
    tr: ['yolda durdurup', 'sahibini denetlemesi', 'kendi kaydından', 'kime ait'],
    en: ['stop requests', 'who owns the invoice', 'own records', 'belongs to whom'],
  },
});

const P = (deneme: Params['deneme'], denetim: Params['denetim']): Params => ({ deneme, denetim });

describe('Web uygulama testi değerleri', () => {
  it('denetim yalnız sayfadaysa üç deneme de tutar, sunucudaysa hiçbiri', () => {
    expect(ALL_PARAMS.map(isOpen)).toEqual([true, false, true, false, true, false]);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['numara', 'yasak', 'fiyat', 'tutar', 'sayfa', 'yasak']);
    expect(ALL_PARAMS.map((p) => changed(p).code)).toEqual([200, 403, 200, 200, 200, 403]);
    expect([changed(P('fiyat', 'arayuz')).tutar, changed(P('fiyat', 'sunucu')).tutar]).toEqual([1, PRICE]);
  });

  it('normal istek denetimin yerinden etkilenmez; sunucu kendi faturasını her zaman verir', () => {
    for (const d of ['numara', 'fiyat', 'sayfa'] as const) {
      expect(normal(P(d, 'sunucu'))).toEqual(normal(P(d, 'arayuz')));
      expect(normal(P(d, 'sunucu')).code).toBe(200);
    }
    const own = Object.entries(INVOICES).find(([, ad]) => ad === USER.ad)![0];
    expect(serve(`GET /fatura/${own}`, 'sunucu').body).toBe('kendi');
    // Kayıtta olmayan fatura da sahibi gibi görünmez.
    expect(serve('GET /fatura/9999', 'sunucu').code).toBe(403);
  });

  it('sunucu yetkiye bakmadıysa tabloda sorulmadı yazar; cevap yalnız son adımda görünür', () => {
    const at = (p: Params, k: number) => frame({ id: 'x', show: 'calisma', p }, k / KINDS.length);
    expect(at(P('numara', 'arayuz'), 4).mmu).toMatchObject({ hit: 1, mark: 'trap' });
    expect(at(P('numara', 'arayuz'), 4).mmu.rows[1]![1]).toMatchObject({ key: 'webtest.cevap.bakmadi' });
    expect(at(P('numara', 'sunucu'), 4).mmu.rows[1]![1]).toMatchObject({ key: 'webtest.cevap.numara' });
    expect(at(P('numara', 'arayuz'), 4).memory.rows[2]!.cells[0]!.text).toBe('');
    expect(at(P('numara', 'arayuz'), 5).memory.rows[2]!.cells[0]!).toMatchObject({ text: { key: 'webtest.yanit.baskasi' }, mark: 'trap' });
    expect(at(P('fiyat', 'sunucu'), 5).memory.rows[2]!.cells[0]!).toMatchObject({ text: { key: 'webtest.yanit.tutar', vars: { x: PRICE } }, mark: 'ok' });
    // Olay satırı denenen şeyi anlatır; sayaç, tablo karar verdiği anda kesinleşir.
    for (const d of ['numara', 'fiyat', 'sayfa'] as const) {
      expect(at(P(d, 'arayuz'), 4).event).toMatchObject({ key: `webtest.ev.denetle.arayuz.${d}` });
      expect([3, 4].map((k) => at(P(d, 'arayuz'), k).trace.stats[0])).toEqual([{ key: 'webtest.sayac.suruyor' }, { key: 'webtest.sayac.var' }]);
      expect(at(P(d, 'sunucu'), 4).trace.stats[0]).toEqual({ key: 'webtest.sayac.yok' });
    }
    // Değişen kısım kutuda tek başına durur.
    expect(['numara', 'fiyat', 'sayfa'].map((d) => at(P(d as Params['deneme'], 'arayuz'), 3).addr.fields[0]!.value)).toEqual(['1043', '1', 'yonetim']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('web-uygulama-testi', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.numara!.metin).toContain(INVOICES['1043']);
      expect(a.fiyat!.metin).toMatch(num(PRICE));
      expect(a.sayfa!.metin).toMatch(num(changed(P('sayfa', 'arayuz')).code));
      expect(a.sunucu!.metin).toMatch(num(changed(P('numara', 'sunucu')).code));
      // Hesabın girdileri soruda da aynı sayılarla geçmeli.
      for (const n of [25, 4, 40]) expect(front[lang].cozumluSoru.soru).toMatch(num(n));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const all = 25 * 4;
      for (const n of [all, all - 40, (all - 40) / 2]) {
        expect(steps).toMatch(num(n));
        expect(front[lang].cozumluSoru.cevap).toMatch(num(n));
      }
    }
  });
});
