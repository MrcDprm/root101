import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { rsaLabTexts } from '../src/i18n/rsa-deney.ts';
import { ALL_PARAMS, decrypted, frame, keyOf, LESSON_STAGES, modPow, rsaDef, simulate, trials, tries } from '../src/lib/rsa.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '16-asimetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'RSA',
  folder: 'rsa',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: rsaDef,
  texts: rsaLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['n ve e', 'çarpanlarına ayırarak', 'm\'yi geri vermesini', '2048 bit'],
    en: ['n and e', 'factoring n', 'gives m back', '2048 bits'],
  },
});

describe('RSA değerleri', () => {
  it('elle hesaplanan anahtarlar ve şifreli mesajlar', () => {
    const k = keyOf('kucuk');
    expect([k.n, k.phi, k.d, k.c]).toEqual([55, 40, 27, 17]);
    const b = keyOf('buyuk');
    expect([b.n, b.phi, b.d, b.c]).toEqual([3233, 3120, 2753, 2557]);
    expect(modPow(4, 3, 33)).toBe(31);
    expect(modPow(31, 7, 33)).toBe(4);
  });

  it('e × d mod φ = 1 ve çözme mesajı geri verir', () => {
    for (const boy of ['kucuk', 'buyuk'] as const) {
      const k = keyOf(boy);
      expect((k.e * k.d) % k.phi).toBe(1);
      expect(decrypted(boy)).toBe(k.m);
      // Kare alıp çarpma, düz BigInt kuvvetiyle aynı sonucu verir.
      expect(modPow(k.m, k.e, k.n)).toBe(Number(BigInt(k.m) ** BigInt(k.e) % BigInt(k.n)));
    }
  });

  it('saldırgan küçük asalları sırayla dener, ilk bölen n’nin küçük çarpanıdır', () => {
    expect(trials('kucuk').map((x) => x.t)).toEqual([2, 3, 5]);
    expect(tries('buyuk')).toBe(16);
    for (const boy of ['kucuk', 'buyuk'] as const) {
      const k = keyOf(boy);
      const last = trials(boy).at(-1)!;
      expect(last.r).toBe(0);
      expect(last.t).toBe(Math.min(k.p, k.q));
      expect(k.p).toBeLessThan(k.q);
      expect(trials(boy).slice(0, -1).every((x) => x.r !== 0)).toBe(true);
    }
  });

  it('adım metinleri benzetimle uyumlu', () => {
    const { front } = readLesson('rsa', UNIT, COURSE);
    const k = keyOf('kucuk');
    const b = keyOf('buyuk');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of [k.n, k.phi, k.d, k.c, k.m]) expect(a.anahtar!.metin).toMatch(num(x));
      for (const x of [k.n, k.d, tries('kucuk')]) expect(a.kucuk!.metin).toMatch(num(x));
      for (const x of [b.n, b.d, b.c, b.m, b.q, tries('buyuk')]) expect(a.buyuk!.metin).toMatch(num(x));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(modPow(4, 3, 33)));
    }
  });

  it('saldırgan m\'yi görmez; p ve q yalnız bölen bulununca dolar', () => {
    for (const p of ALL_PARAMS.filter((x) => x.kim === 'saldirgan')) {
      const n = simulate(p).length;
      const first = frame({ id: 'x', show: 'calisma', p }, 1 / n);
      expect(first.addr.fields.find((f) => f.name === 'm')!.value).toBe('?');
      for (let k = 1; k <= n; k++) {
        const s = simulate(p).slice(0, k);
        const found = s.some((x) => x.kind === 'bol' && x.r === 0);
        const row = frame({ id: 'x', show: 'calisma', p }, k / n).memory.rows[2]!;
        expect(row.cells[0]!.text !== '').toBe(found);
        expect(row.cells[1]!.text !== '').toBe(found);
      }
    }
  });
});
