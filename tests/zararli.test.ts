import { describe, expect, it } from 'vitest';
import { saldiriSceneTexts } from '../src/i18n/saldiri-sahne.ts';
import { zararliLabTexts } from '../src/i18n/zararli-deney.ts';
import { ALL_PARAMS, frame, infectedCount, LESSON_STAGES, MISSED, N, pcName, simulate, TROJAN_FILE, VIRUS_FILE, zararliDef, type Params } from '../src/lib/zararli.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '20-saldirilar-savunma';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Zararlı yazılım türleri',
  folder: 'zararli-yazilim',
  unit: UNIT,
  course: COURSE,
  scene: saldiriSceneTexts,
  def: zararliDef,
  texts: zararliLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['ağdan yayılması', 'ağ açığını kullanmadığı', 'yararlı program sanıp', 'özeti değiştiği'],
    en: ['by network without waiting', 'does not use the network flaw', 'as a useful program', 'changed the hash'],
  },
});

const P = (tur: Params['tur'], onlem: Params['onlem']): Params => ({ tur, onlem });

describe('Zararlı yazılım değerleri', () => {
  it('yama yalnız solucanı, izin listesi üçünü de durdurur', () => {
    // Sıra: virüs, solucan, truva atı; her biri önlemsiz, yama, izin listesi.
    expect(ALL_PARAMS.map(infectedCount)).toEqual([4, 4, 0, 6, 1, 0, 2, 2, 0]);
    expect(simulate(P('solucan', 'yama')).at(-1)!.infected).toEqual([MISSED]);
  });

  it('solucan her adımda bulaşan makine sayısı kadar ve konuk dizüstünden yeni hedef dener', () => {
    expect(simulate(P('solucan', 'yok')).map((x) => x.infected.length)).toEqual([1, 3, 6]);
    expect(simulate(P('solucan', 'yama')).map((x) => x.hits.map((h) => h.pc))).toEqual([[0], [1], [2], [3], [4, 5]]);
    for (const p of ALL_PARAMS.filter((x) => x.tur === 'solucan')) expect(simulate(p).flatMap((x) => x.hits.map((h) => h.pc))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('bulaşan makine kırmızı, direnen yeşil; komuta bağlantısı yalnız kurulan truva atında', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('virus', 'yok')).memory.rows[0]!.cells.map((c) => c.mark)).toEqual(['trap', null, 'trap', 'trap', null, 'trap']);
    expect(end(P('solucan', 'yama')).memory.rows[0]!.cells.map((c) => c.mark)).toEqual(['ok', 'ok', 'ok', 'trap', 'ok', 'ok']);
    expect(simulate(P('truva', 'yok')).map((x) => x.kind)).toEqual(['kur', 'baglan', 'kur', 'baglan']);
    expect(simulate(P('truva', 'izin')).map((x) => x.kind)).toEqual(['kur', 'kur']);
    expect(end(P('virus', 'yok')).trace.items.map((x) => x.mark)).toEqual(['trap', 'trap', 'trap', null, 'trap']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('zararli-yazilim', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(VIRUS_FILE);
      expect(a.virus!.metin).toMatch(num(infectedCount(P('virus', 'yok'))));
      expect(a.solucan!.metin).toMatch(num(simulate(P('solucan', 'yok')).length));
      expect(a.solucan!.metin).toMatch(num(N));
      expect(a.truva!.metin).toContain(TROJAN_FILE);
      expect(a.truva!.metin).toMatch(num(infectedCount(P('truva', 'yok'))));
      expect(a.yama!.metin).toMatch(num(N - 1));
      expect(a.yama!.metin).toContain(pcName(MISSED));
      // Sayı her dakika ikiye katlanır; 1000'i ilk geçen 2 üzeri 10.
      const minutes = Math.ceil(Math.log2(1000));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      expect(steps).toMatch(num(2 ** (minutes - 1)));
      expect(steps).toMatch(num(2 ** minutes));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(minutes));
    }
  });
});
