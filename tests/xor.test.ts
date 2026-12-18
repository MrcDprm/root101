import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { xorLabTexts } from '../src/i18n/xor-deney.ts';
import { ALL_PARAMS, bytesOf, cipher, hex, LESSON_STAGES, MESSAGES, mixOf, outcomeOf, simulate, xorDef, type Params } from '../src/lib/xor.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '15-simetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'XOR ve tek kullanımlık şerit',
  folder: 'xor-tek-kullanimlik',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: xorDef,
  texts: xorLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Rastgele, mesaj kadar', 'düz metinlerin XOR', '41, yani A', 'yalnız 256'],
    en: ['Random, message long', 'XOR of the plaintexts', '41, the letter A', 'only 256'],
  },
});

const P = (anahtar: Params['anahtar'], kullanim: Params['kullanim']): Params => ({ anahtar, kullanim });
const hexes = (xs: readonly number[]) => xs.map(hex).join(' ');

describe('XOR ve tek kullanımlık şerit değerleri', () => {
  it('elle hesaplanan şifreli baytlar', () => {
    expect(hexes(cipher(P('tek', 'bir'), 0))).toBe('6F E0 13 DB');
    expect(hexes(cipher(P('tek', 'iki'), 1))).toBe('7F F4 12 D3');
    expect(hexes(cipher(P('kisa', 'bir'), 0))).toBe('79 6B 66 63');
    expect(0x41 ^ 0x2a).toBe(0x6b);
  });

  it('XOR kendi tersidir; aynı anahtarla iki şifreli metnin XOR’u iki düz metnin XOR’udur', () => {
    for (const p of ALL_PARAMS) for (const s of simulate(p)) expect(s.c ^ s.k).toBe(s.p);
    const [a, b] = MESSAGES.map(bytesOf);
    for (const anahtar of ['tek', 'kisa'] as const) expect(mixOf(P(anahtar, 'iki'))).toEqual(a!.map((x, i) => x ^ b![i]!));
    expect(hexes(mixOf(P('tek', 'iki')))).toBe('10 14 01 08');
  });

  it('saldırganın elde ettiği', () => {
    expect(outcomeOf(P('tek', 'bir'))).toBe('gizli');
    expect(outcomeOf(P('tek', 'iki'))).toBe('sizdi');
    expect(outcomeOf(P('kisa', 'bir'))).toBe('kaba');
    expect(outcomeOf(P('kisa', 'iki'))).toBe('kaba');
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('xor-tek-kullanimlik', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain('3C A1 5F 92');
      expect(a.tek!.metin).toContain(hexes(cipher(P('tek', 'bir'), 0)));
      expect(a.iki!.metin).toContain(hexes(cipher(P('tek', 'iki'), 1)));
      expect(a.iki!.metin).toContain(hexes(mixOf(P('tek', 'iki'))));
      expect(a.kisa!.metin).toContain(hexes(cipher(P('kisa', 'bir'), 0)));
      expect(front[lang].cozumluSoru.cevap).toContain(hex(0x41 ^ 0x2a));
    }
  });
});
