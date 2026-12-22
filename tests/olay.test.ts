import { describe, expect, it } from 'vitest';
import { olayLabTexts } from '../src/i18n/olay-deney.ts';
import { saldiriSceneTexts } from '../src/i18n/saldiri-sahne.ts';
import { ALARM, ALL_PARAMS, clock, ENTRY, found, frame, KINDS, LESSON_STAGES, MOVE_AT, olayDef, openPath, outcomeOf, QUESTIONS, type Params } from '../src/lib/olay.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '20-saldirilar-savunma';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Olay müdahalesi',
  folder: 'olay-mudahalesi',
  unit: UNIT,
  course: COURSE,
  scene: saldiriSceneTexts,
  def: olayDef,
  texts: olayLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => KINDS.length,
  answers: {
    tr: ['diskini kopyalamak', 'onları silebildiği', 'disk incelenmediği', 'planı düzeltmeye'],
    en: ['Copy its memory', 'can delete them', 'was not examined', 'Improving the plan'],
  },
});

const P = (hamle: Params['hamle'], kayit: Params['kayit']): Params => ({ hamle, kayit });

describe('Olay müdahalesi değerleri', () => {
  it('her birleşimde cevaplanan sorular ve açık kalan yol kanıta göre', () => {
    expect(ALL_PARAMS.map(found)).toEqual([[], ['giris', 'veri'], ['giris', 'hesap'], ['giris', 'hesap', 'veri']]);
    expect(ALL_PARAMS.map(openPath)).toEqual(['giris', 'hesap', null, null]);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['acik', 'hesap', 'belirsiz', 'tamam']);
    expect([ENTRY, ALARM, MOVE_AT].map(clock)).toEqual(['02.10', '09.00', '09.20']);
  });

  it('saldırgan yalnız açık yol kaldığında döner; dönüş kırmızı, kapanan yollar yeşil', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    const hosts = (p: Params) => end(p).memory.rows.slice(0, 2).map((r) => r.cells[0]!);
    expect(hosts(P('sil', 'yerel')).map((c) => [c.text, c.mark])).toEqual([[{ key: 'olay.hal.dondu' }, 'trap'], [{ key: 'olay.hal.gizli' }, 'miss']]);
    expect(hosts(P('sil', 'merkezi')).map((c) => [c.text, c.mark])).toEqual([[{ key: 'olay.hal.yamali' }, 'ok'], [{ key: 'olay.hal.dondu' }, 'trap']]);
    for (const kayit of ['yerel', 'merkezi'] as const) expect(hosts(P('yalit', kayit)).map((c) => c.text)).toEqual([{ key: 'olay.hal.yamali' }, { key: 'olay.hal.temiz' }]);
    expect(ALL_PARAMS.map((p) => end(p).trace.items[4]!.mark)).toEqual(['trap', 'trap', 'ok', 'ok']);
  });

  it('ders saldırgan içerideyken başlar; başlangıç yazısı ünitenin ortak yazısı değildir', () => {
    for (const p of ALL_PARAMS) expect(frame({ id: 'x', show: 'hazir', p }, 1)).toMatchObject({ event: { key: 'olay.basla' }, summary: null });
  });

  it('cevaplar incelemeden önce görünmez', () => {
    const at = (k: number) => frame({ id: 'x', show: 'calisma', p: P('yalit', 'merkezi') }, k / KINDS.length);
    expect(at(2).mmu.rows.every((r) => r[1] === '-' && r[2] === '-')).toBe(true);
    expect(at(3).mmu.rows.map((r) => r[2])).toEqual(QUESTIONS.map(() => ({ key: 'olay.cevap.var' })));
    expect(at(1).memory.rows[2]!.cells[0]!.text).toEqual({ key: 'olay.kopya.bekler' });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('olay-mudahalesi', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(clock(ENTRY));
      expect(a.kurulum!.metin).toContain(clock(ALARM));
      expect(a.sil!.metin).toContain(clock(MOVE_AT));
      expect(a.merkezi!.metin).toMatch(num(found(P('sil', 'merkezi')).length));
      expect(a.ikisi!.metin).toMatch(num(QUESTIONS.length));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const react = MOVE_AT - ALARM;
      for (const n of [ALARM - ENTRY, MOVE_AT - ENTRY, (MOVE_AT - ENTRY) * 5, 30 + react, (30 + react) * 5]) expect(steps).toMatch(num(n));
      for (const n of [ALARM - ENTRY, (MOVE_AT - ENTRY) * 5, (30 + react) * 5]) expect(front[lang].cozumluSoru.cevap).toMatch(num(n));
    }
  });
});
