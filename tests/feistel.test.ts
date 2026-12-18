import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { feistelLabTexts } from '../src/i18n/feistel-deney.ts';
import { ALL_PARAMS, decrypt, encrypt, F, feistelDef, hex, LESSON_STAGES, outputOf, PLAIN, ROUND_KEYS, ROUNDS, SBOX, simulate, type Params } from '../src/lib/feistel.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '15-simetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Blok şifreler ve DES',
  folder: 'blok-sifreler',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: feistelDef,
  texts: feistelLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['ters sırayla', '56 bitlik anahtarı', 'Sağ yarı', 'C1'],
    en: ['round keys reversed', '56-bit key', 'right half', 'C1'],
  },
});

const P = (yon: Params['yon'], tur: Params['tur']): Params => ({ yon, tur });

describe('Blok şifreler değerleri', () => {
  it('F tablosu tersinir değil, yine de her tur sayısında çözme şifrelemeyi geri alır', () => {
    expect(new Set(SBOX).size).toBeLessThan(16);
    for (const tur of ROUNDS) for (let x = 0; x < 256; x++) expect(decrypt(encrypt(x, tur), tur)).toBe(x);
    for (const tur of ROUNDS) expect(outputOf(P('coz', tur))).toBe(PLAIN);
  });

  it('elle hesaplanan bloklar; tek turda sağ yarı olduğu gibi geçer', () => {
    expect(F(0x4, 0x9)).toBe(0xa);
    expect(hex(encrypt(PLAIN, 1))).toBe('14');
    expect(hex(encrypt(PLAIN, 2))).toBe('61');
    expect(hex(encrypt(PLAIN, 4))).toBe('C1');
    for (let x = 0; x < 256; x++) expect(encrypt(x, 1) & 0xf).toBe(x & 0xf);
  });

  it('her turda bir yarı yalnız XOR ile değişir', () => {
    for (const p of ALL_PARAMS)
      for (const r of simulate(p)) {
        if (r.last) expect([r.nl, r.nr]).toEqual([r.l ^ r.f, r.r]);
        else expect([r.nl, r.nr]).toEqual([r.r, r.l ^ r.f]);
      }
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('blok-sifreler', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.bir!.metin).toContain(hex(encrypt(PLAIN, 1)));
      expect(a.dort!.metin).toContain(hex(encrypt(PLAIN, 4)));
      // Çözme adımı: şifreli blokla başlar, anahtarları ters sırayla sayar ve düz blokla biter.
      const coz = a.coz!.metin;
      const back = [...ROUND_KEYS].reverse().map((k) => k.toString(16).toUpperCase());
      expect(coz.startsWith(hex(encrypt(PLAIN, 4)))).toBe(true);
      expect(coz).toContain(`${back.slice(0, 3).join(', ')} ${lang === 'tr' ? 've' : 'and'} ${back[3]}`);
      expect(coz.indexOf(hex(PLAIN))).toBeGreaterThan(coz.indexOf(`${back[3]}.`));
      expect(front[lang].cozumluSoru.cevap).toContain(hex(encrypt(PLAIN, 1)));
    }
  });
});
