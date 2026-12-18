import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { yonetimLabTexts } from '../src/i18n/yonetim-deney.ts';
import { ALL_PARAMS, EVERY, frame, LESSON_STAGES, longTermOf, readable, readableCount, SESSION_KEYS, SESSIONS, simulate, stolen, yonetimDef, type Params } from '../src/lib/yonetim.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '16-asimetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Anahtar yönetimi',
  folder: 'anahtar-yonetimi',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: yonetimDef,
  texts: yonetimLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['RSA çok yavaş', 'hepsi çözüldü', 'geçmişi açmamasını', 'zararını sınırlar'],
    en: ['RSA is too slow', 'Every recorded session', 'cannot open the past', 'limits the damage'],
  },
});

const P = (tasima: Params['tasima'], yenileme: Params['yenileme']): Params => ({ tasima, yenileme });

describe('Anahtar yönetimi değerleri', () => {
  it('çalınan anahtar ve açılan oturumlar', () => {
    expect(ALL_PARAMS.map(readableCount)).toEqual([6, 3, 0, 0]);
    expect(stolen(P('rsa', 'yok'))).toBe('U1');
    expect(stolen(P('rsa', 'uc'))).toBe('U2');
    // Yenilemeden sonra yalnız son oturumlar açılır; ilk oturumlar silinen U1 ile taşınmıştı.
    expect(readable(P('rsa', 'uc'))).toEqual([false, false, false, true, true, true]);
    expect(longTermOf(P('rsa', 'uc'), EVERY)).toBe('U2');
    expect(new Set(SESSION_KEYS).size).toBe(SESSIONS);
  });

  it('geçici Diffie-Hellman’da hiçbir oturum açılmaz; yenileme bunu değiştirmez', () => {
    for (const yenileme of ['yok', 'uc'] as const) expect(readable(P('dh', yenileme)).some(Boolean)).toBe(false);
  });

  it('adım metinleri benzetimle uyumlu', () => {
    const { front } = readLesson('anahtar-yonetimi', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.rsa!.metin).toContain(SESSION_KEYS[0]);
      expect(a.rsa!.metin).toContain(SESSION_KEYS.at(-1));
      expect(a.rsa!.metin).toMatch(num(readableCount(P('rsa', 'yok'))));
      expect(a.yenileme!.metin).toMatch(num(readableCount(P('rsa', 'uc'))));
      expect(a.yenileme!.metin).toContain(stolen(P('rsa', 'uc')));
      expect(a.yenileme!.metin).toMatch(num(EVERY + 1));
      expect(a.dh!.metin).toMatch(num(readableCount(P('dh', 'yok'))));
    }
  });

  it('sızıntıdan sonra yalnız açılan oturumların hücreleri kırmızı', () => {
    for (const p of ALL_PARAMS) {
      const rows = frame({ id: 'x', show: 'calisma', p }, 1).memory.rows;
      const open = readable(p);
      for (const row of rows) expect(row.cells.map((c) => c.mark === 'trap')).toEqual(open);
    }
  });
});
