import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { imzaLabTexts } from '../src/i18n/imza-deney.ts';
import { ALI, ALL_PARAMS, EVE, expected, fromSignature, frame, hashFor, imzaDef, LESSON_STAGES, outcomeOf, signature, simulate, type Params } from '../src/lib/imza.ts';
import { modPow } from '../src/lib/rsa.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '17-hash-imza';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Dijital imza',
  folder: 'dijital-imza',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: imzaDef,
  texts: imzaLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Gizli anahtarlı atar', 'yeni özetten 850', 'kimin yazdığını', 'sertifikayla'],
    en: ['private key holder signs', 'new hash 850', 'who wrote', 'certificate'],
  },
});

const P = (saldiri: Params['saldiri'], dogrulama: Params['dogrulama']): Params => ({ saldiri, dogrulama });

describe('Dijital imza değerleri', () => {
  it('iki anahtar da geçerli RSA anahtarı; elle hesaplanan özet ve imzalar', () => {
    expect([53 * 61, 47 * 59]).toEqual([ALI.n, EVE.n]);
    expect((ALI.e * ALI.d) % (52 * 60)).toBe(1);
    expect((EVE.e * EVE.d) % (46 * 58)).toBe(1);
    expect([hashFor('190 TL', ALI), hashFor('990 TL', ALI), hashFor('990 TL', EVE)]).toEqual([549, 850, 1770]);
    expect([signature(P('yok', 'dizin')), signature(P('anahtar', 'dizin'))]).toEqual([1525, 295]);
    expect(modPow(8, 27, 55)).toBe(2);
    expect(modPow(2, 3, 55)).toBe(8);
  });

  it('gerçek imza geçer, değişen mesaj ve sertifikalı anahtar saldırıyı yakalar, denetimsiz dizin sahteyi geçirir', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['gercek', 'gercek', 'red', 'red', 'sahte', 'red']);
    expect([fromSignature(P('mesaj', 'dizin')), expected(P('mesaj', 'dizin'))]).toEqual([549, 850]);
    expect([fromSignature(P('anahtar', 'dizin')), expected(P('anahtar', 'dizin'))]).toEqual([1770, 1770]);
    expect([fromSignature(P('anahtar', 'sertifika')), expected(P('anahtar', 'sertifika'))]).toEqual([1832, 850]);
  });

  it('sonda Bora\'nın sonucu sahte kabulde kırmızı, öteki durumlarda yeşil', () => {
    const result = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[2]!.cells[2]!.mark;
    expect(ALL_PARAMS.map(result)).toEqual(['ok', 'ok', 'ok', 'ok', 'trap', 'ok']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('dijital-imza', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of [hashFor('190 TL', ALI), signature(P('yok', 'dizin'))]) expect(a.imza!.metin).toMatch(num(x));
      for (const x of [fromSignature(P('mesaj', 'dizin')), expected(P('mesaj', 'dizin'))]) expect(a.mesaj!.metin).toMatch(num(x));
      for (const x of [EVE.n, signature(P('anahtar', 'dizin')), expected(P('anahtar', 'dizin'))]) expect(a.anahtar!.metin).toMatch(num(x));
      for (const x of [fromSignature(P('anahtar', 'sertifika')), expected(P('anahtar', 'sertifika'))]) expect(a.sertifika!.metin).toMatch(num(x));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(modPow(8, 27, 55)));
    }
  });
});
