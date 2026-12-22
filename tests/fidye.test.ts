import { describe, expect, it } from 'vitest';
import { fidyeLabTexts } from '../src/i18n/fidye-deney.ts';
import { saldiriSceneTexts } from '../src/i18n/saldiri-sahne.ts';
import { ALL_PARAMS, cipherOf, crypt, DOC, fidyeDef, FILES, frame, LESSON_STAGES, outcomeOf, plainOf, simulate, type Params } from '../src/lib/fidye.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '20-saldirilar-savunma';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Fidye yazılımı',
  folder: 'fidye-yazilimi',
  unit: UNIT,
  course: COURSE,
  scene: saldiriSceneTexts,
  def: fidyeDef,
  texts: fidyeLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Yalnız saldırgan', 'ona da yazabildiği', 'yayınlamakla tehdit', 'Sızan verinin'],
    en: ['only the attacker', 'could write to it', 'threatening to publish', 'leaked data'],
  },
});

const P = (yedek: Params['yedek'], saldiri: Params['saldiri']): Params => ({ yedek, saldiri });

describe('Fidye yazılımı değerleri', () => {
  it('yalnız ayrı yerdeki yedek dosyaları geri getirir; sızıntıyı hiçbir yedek değiştirmez', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['kayip', 'kayipsizdi', 'kayip', 'kayipsizdi', 'geri', 'gerisizdi']);
    expect(ALL_PARAMS.map((p) => simulate(p).at(-1)!.leaked)).toEqual([false, true, false, true, false, true]);
    // Veri şifrelemeden önce sızar.
    const kinds = simulate(P('yok', 'cift')).map((x) => x.kind);
    expect(kinds.indexOf('sizdir')).toBeLessThan(kinds.indexOf('sifrele'));
  });

  it('şifreli içerik her dosyada açık halinden farklı, aynı anahtarla geri açılır', () => {
    FILES.forEach((_, i) => {
      expect(plainOf(i)).toHaveLength(4);
      expect(cipherOf(i)).not.toEqual(plainOf(i));
      expect(crypt(cipherOf(i), i)).toEqual(plainOf(i));
    });
  });

  it('bağlı yedek asıl dosyalarla aynı adımda şifrelenir; ayrı yedek hep okunur kalır', () => {
    const texts = (p: Params, row: number, q = 1) => frame({ id: 'x', show: 'calisma', p }, q).memory.rows[row]!.cells.map((c) => c.text);
    expect(texts(P('bagli', 'sifre'), 2)).toEqual(texts(P('bagli', 'sifre'), 1));
    expect(simulate(P('bagli', 'sifre')).map((x) => x.backup)).toEqual(['acik', 'acik', 'sifreli', 'sifreli', 'sifreli']);
    expect(simulate(P('ayri', 'cift')).every((x) => x.backup === 'acik')).toBe(true);
    expect(texts(P('ayri', 'sifre'), 1)[0]).toBe('4f 63 61 6b');
    expect(frame({ id: 'x', show: 'calisma', p: P('ayri', 'sifre') }, 1).memory.rows[1]!.cells.every((c) => c.mark === 'ok')).toBe(true);
    expect(frame({ id: 'x', show: 'calisma', p: P('yok', 'sifre') }, 1).memory.rows[1]!.cells.every((c) => c.mark === 'trap')).toBe(true);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('fidye-yazilimi', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(DOC);
      for (const x of Object.values(a)) expect(x.metin).toMatch(num(FILES.length));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const big = (n: number) => n.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
      const mb = 1800 * 1000;
      expect(steps).toContain(big(mb));
      expect(steps).toContain(big(mb / 500));
      expect(steps).toMatch(num(14 - 2));
      expect(steps).toMatch(num(mb / 500 / 3600));
      for (const n of [14 - 2, mb / 500 / 3600]) expect(front[lang].cozumluSoru.cevap).toMatch(num(n));
    }
  });
});
