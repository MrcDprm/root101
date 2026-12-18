import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { hmacLabTexts } from '../src/i18n/hmac-deney.ts';
import { ALL_PARAMS, deliveries, forgedTag, frame, hmacDef, KEY, LESSON_STAGES, outcomeOf, paid, simulate, tagOf, type Params } from '../src/lib/hmac.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '17-hash-imza';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'MAC ve HMAC',
  folder: 'hmac',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: hmacDef,
  texts: hmacLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Herkes aynı özeti', 'Uzunluk uzatma', 'K olmadan', 'yine doğrudur'],
    en: ['Anyone can compute', 'length extension', 'Without K', 'still valid'],
  },
});

const P = (etiket: Params['etiket'], saldirgan: Params['saldirgan']): Params => ({ etiket, saldirgan });
const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const mac = (s: string) => createHmac('sha256', KEY).update(s).digest('hex').slice(0, 8);

describe('MAC ve HMAC değerleri', () => {
  it('etiketler Node crypto ile aynı', () => {
    expect([tagOf('ozet', '190 TL'), tagOf('ozet', '990 TL')]).toEqual([sha('190 TL'), sha('990 TL')]);
    expect([tagOf('hmac', '190 TL'), tagOf('hmac', '990 TL')]).toEqual([mac('190 TL'), mac('990 TL')]);
    expect([tagOf('hmac', '190 TL'), tagOf('hmac', '990 TL')]).toEqual(['3189de63', 'ff588162']);
  });

  it('düz özette sahte emir geçer, HMAC değiştirmeyi yakalar, tekrarı yakalamaz', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['sahte', 'tekrar', 'red', 'tekrar']);
    expect(ALL_PARAMS.map(paid)).toEqual([990, 380, 0, 380]);
    // HMAC'te saldırganın anahtarı yok; elindeki tek etiket eski mesajınki.
    expect(forgedTag(P('hmac', 'degistirir'))).toBe(tagOf('hmac', '190 TL'));
    expect(deliveries(P('hmac', 'degistirir'))[0]!.expected).toBe(tagOf('hmac', '990 TL'));
  });

  it('sonda ödenen hücresi saldırgana ödemede kırmızı, reddedilen saldırıda yeşil', () => {
    const paidCell = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[2]!.cells[2]!.mark;
    expect(ALL_PARAMS.map(paidCell)).toEqual(['trap', 'trap', 'ok', 'trap']);
  });

  it('saldırganın hamlesi yalnız kendi adımında kırmızı', () => {
    // Değiştirme 3., tekrar 4. adımdır; ikisi de sonraki adımda işaretsiz kalır, imza konusundaki gibi.
    const eve = (p: Params, q: number) => frame({ id: 'x', show: 'calisma', p }, q).memory.rows[1]!.cells[2]!.mark;
    expect([eve(P('ozet', 'degistirir'), 3 / 4), eve(P('ozet', 'degistirir'), 1)]).toEqual(['trap', null]);
    expect([eve(P('hmac', 'tekrarlar'), 4 / 5), eve(P('hmac', 'tekrarlar'), 1)]).toEqual(['trap', null]);
  });

  it('adım metinleri benzetimle uyumlu', () => {
    const { front } = readLesson('hmac', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.ozet!.metin).toContain(sha('190 TL'));
      expect(a.ozet!.metin).toContain(sha('990 TL'));
      expect(a.hmac!.metin).toContain(mac('190 TL'));
      expect(a.hmac!.metin).toContain(mac('990 TL'));
      expect(a.tekrar!.metin).toContain(String(paid(P('hmac', 'tekrarlar'))));
    }
  });
});
