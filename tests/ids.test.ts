import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { idsLabTexts } from '../src/i18n/ids-deney.ts';
import { ALL_PARAMS, frame, idsDef, leaked, LESSON_STAGES, matchOf, outcomeOf, PAYLOAD, PRODUCTS, simulate, type Params } from '../src/lib/ids.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'IDS ve IPS',
  folder: 'ids-ips',
  unit: UNIT,
  course: COURSE,
  scene: agGuvenligiSceneTexts,
  def: idsDef,
  texts: idsLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['yolunda durup', 'imzanın desenine', 'Saldırı sanılan', 'öğrenilmiş halinden'],
    en: ['traffic path', 'no signature pattern', 'taken for an attack', 'learned picture'],
  },
});

const P = (kip: Params['kip'], istek: Params['istek']): Params => ({ kip, istek });

describe('IDS ve IPS değerleri', () => {
  it('bilinen yazılış imzaya uyar, değiştirilmiş uymaz; normal istekler hiçbir imzaya uymaz', () => {
    expect(matchOf(PAYLOAD.bilinen)).toBe(0);
    expect(matchOf(PAYLOAD.degistirilmis)).toBe(null);
    expect(matchOf('7')).toBe(null);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['alarm', 'kacti', 'engel', 'kacti']);
    // IDS alarm yazsa da istek sunucuya ulaşır; yalnız IPS'in eşleşen isteği ulaşmaz.
    expect(ALL_PARAMS.map(leaked)).toEqual([PRODUCTS, PRODUCTS, 0, PRODUCTS]);
    for (const p of ALL_PARAMS) expect(simulate(p).slice(0, 2).every((x) => x.reached && x.sig === null)).toBe(true);
  });

  it('engellenen saldırı yeşil, alarmla geçen sarı, görülmeden geçen kırmızı', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('ids', 'bilinen')).trace.items.map((x) => x.mark)).toEqual(['ok', 'ok', 'miss', 'miss']);
    expect(end(P('ips', 'bilinen')).trace.items.map((x) => x.mark)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(end(P('ips', 'degistirilmis')).trace.items.map((x) => x.mark)).toEqual(['ok', 'ok', 'trap', 'trap']);
    expect(end(P('ips', 'bilinen')).memory.rows[1]!.cells[2]!.text).toBe('');
    expect(end(P('ids', 'bilinen')).memory.rows[2]!.cells[2]!).toMatchObject({ text: 'sid 1001', mark: 'miss' });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('ids-ips', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain('OR 1=1');
      expect(a.ids!.metin).toContain(String(PRODUCTS));
      expect(a.kacti!.metin).toContain('OR 2>1');
      expect(a.kacti!.metin).toContain(String(PRODUCTS));
      // 200.000 isteğin 10'u saldırı; kalanların binde biri yaklaşık 200, toplam 210 engel.
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const normal = 200_000 - 10;
      const wrong = Math.round(normal / 1000);
      expect(steps).toContain(normal.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US'));
      expect(steps).toMatch(num(wrong));
      expect(steps).toMatch(num(wrong + 10));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(wrong + 10));
    }
  });
});
