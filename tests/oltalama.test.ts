import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { oltalamaLabTexts } from '../src/i18n/oltalama-deney.ts';
import { saldiriSceneTexts } from '../src/i18n/saldiri-sahne.ts';
import { ALL_PARAMS, codeAt, DELAY, FAKE, frame, LESSON_STAGES, oltalamaDef, PASSWORD, REAL, signFor, simulate, TYPED_AT, typedCode, validCode, verdictOf, WINDOW, type Params } from '../src/lib/oltalama.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '20-saldirilar-savunma';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Sosyal mühendislik ve oltalama',
  folder: 'sosyal-muhendislik',
  unit: UNIT,
  course: COURSE,
  scene: saldiriSceneTexts,
  def: oltalamaDef,
  texts: oltalamaLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Alan adının', 'geçerliyken ilettiği', 'kaydı olmadığı', 'Bilinen numarasından'],
    en: ['Its domain differs', 'relayed the code while valid', 'no entry for that domain', 'known number'],
  },
});

const P = (giris: Params['giris'], site: Params['site']): Params => ({ giris, site });

// RFC 6238 kodunun Node crypto ile bağımsız hesabı.
const nodeCode = (seconds: number) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(seconds / WINDOW)));
  const mac = createHmac('sha256', Buffer.from('banka ile telefonun ortak anahtarı', 'utf-8')).update(counter).digest();
  const n = (mac.readUInt32BE(mac[31]! & 15) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, '0');
};

describe('Oltalama değerleri', () => {
  it('parola iki sitede de, kod yalnız anında iletilince işe yarar; güvenlik anahtarı ikisinde de korur', () => {
    expect(ALL_PARAMS.map(verdictOf)).toEqual(['girdi', 'girdi', 'eskikod', 'girdi', 'imzayok', 'imzayok']);
    expect(signFor(REAL)).toMatch(/^[0-9a-f]{8}$/);
    expect(signFor(FAKE)).toBeNull();
  });

  it('kodlar Node crypto ile aynı; dilim içinde değişmez, dilim değişince değişir', () => {
    for (const t of [0, 59, TYPED_AT, TYPED_AT + 600, 1_111_111_109]) expect(codeAt(t)).toBe(nodeCode(t));
    expect(Math.floor((TYPED_AT + DELAY.araci) / WINDOW)).toBe(Math.floor(TYPED_AT / WINDOW));
    expect(validCode('araci')).toBe(typedCode());
    expect(validCode('form')).not.toBe(typedCode());
  });

  it('bankanın kararı içeri alınca kırmızı, reddedince yeşil; imza sahte siteye hiç geçmez', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(ALL_PARAMS.map((p) => end(p).memory.rows[2]!.cells[0]!.mark)).toEqual(['trap', 'trap', 'ok', 'trap', 'ok', 'ok']);
    expect(end(P('anahtar', 'araci')).memory.rows[1]!.cells[1]!.text).toEqual({ key: 'oltalama.imzayok' });
    expect(end(P('kod', 'form')).addr.fields.map((f) => f.value)).toEqual([typedCode(), validCode('form')]);
    expect(simulate(P('parola', 'form'))).not.toContain('ikinci');
    // Anahtar sahte ad için kayıt bulamaz; banka ise kayıt olmadığı için değil, imza gelmediği için reddeder.
    const key = (q: number) => frame({ id: 'x', show: 'calisma', p: P('anahtar', 'araci') }, q).addr.result;
    expect(key(4 / 5)).toEqual({ key: 'oltalama.sonuc.kayityok' });
    expect(key(1)).toEqual({ key: 'oltalama.sonuc.imzayok' });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('sosyal-muhendislik', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(REAL);
      expect(a.kurulum!.metin).toContain(FAKE);
      expect(a.parola!.metin).toContain(PASSWORD);
      expect(a.kod!.metin).toContain(typedCode());
      expect(a.kod!.metin).toContain(validCode('form'));
      expect(a.kod!.metin).toMatch(num(DELAY.form / 60));
      expect(a.araci!.metin).toContain(typedCode());
      expect(a.araci!.metin).toMatch(num(DELAY.araci));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      expect(steps).toMatch(num(DELAY.form));
      expect(steps).toMatch(num(DELAY.form / WINDOW));
      expect(steps).toContain('14.00.07');
      expect(front[lang].cozumluSoru.cevap).toMatch(num(DELAY.araci));
    }
  });
});
