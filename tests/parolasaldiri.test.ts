import { describe, expect, it } from 'vitest';
import { parolaSaldiriLabTexts } from '../src/i18n/parolasaldiri-deney.ts';
import { somuruSceneTexts } from '../src/i18n/somuru-sahne.ts';
import { ACCOUNTS, ALL_PARAMS, countOf, frame, LEAK, LESSON_STAGES, LOCK_AFTER, outcomeOf, parolaSaldiriDef, simulate, SPRAY, VICTIM, WORDS, type Params } from '../src/lib/parolasaldiri.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '23-somuru';
const COURSE = 'sizma';
memTopicTests({
  name: 'Parola saldırıları',
  folder: 'parola-saldirilari',
  unit: UNIT,
  course: COURSE,
  scene: somuruSceneTexts,
  def: parolaSaldiriDef,
  texts: parolaSaldiriLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['çok hesapta', 'iki sitede', 'dışarıda bırakabilmesi', 'Deneme sayısını'],
    en: ['on many accounts', 'on two sites', 'keep the real user out', 'number, speed and hours'],
  },
});

const P = (saldiri: Params['saldiri'], savunma: Params['savunma']): Params => ({ saldiri, savunma });

describe('Parola saldırıları değerleri', () => {
  it('hesap kilidi yalnız kaba kuvveti durdurur; ikinci adım üçünde de girişi keser', () => {
    // Sıra: kaba, püskürtme, sızan; her biri savunmasız, kilit, ikinci adım.
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['girdi', 'kilit', 'belli', 'girdi', 'girdi', 'belli', 'girdi', 'girdi', 'belli']);
    expect(ALL_PARAMS.map((p) => countOf(p, 'girildi'))).toEqual([1, 0, 0, 2, 2, 0, 1, 1, 0]);
    expect(ALL_PARAMS.map((p) => simulate(p).at(-1)!.tries)).toEqual([6, 6, 6, 12, 12, 12, 4, 4, 4]);
  });

  it('kilitli hesap doğru parolayı da reddeder; püskürtmede hiçbir hesap sınıra yaklaşmaz', () => {
    expect(simulate(P('kaba', 'kilit')).map((x) => x.result)).toEqual(['yanlis', 'yanlis', 'yanlis', 'yanlis', 'kilitlendi', 'kilitli']);
    expect(ACCOUNTS.find((a) => a.ad === VICTIM)!.parola).toBe(WORDS.at(-1));
    // Kilitlendikten sonra yanlış sayısı artmaz.
    expect(simulate(P('kaba', 'kilit')).at(-1)!.wrong[VICTIM]).toBe(LOCK_AFTER);
    expect(Math.max(...Object.values(simulate(P('puskurtme', 'kilit')).at(-1)!.wrong))).toBe(SPRAY.length);
    expect(Object.entries(simulate(P('puskurtme', 'kilit')).at(-1)!.state).filter(([, x]) => x === 'girildi').map(([ad]) => ad)).toEqual(['ayse', 'can']);
  });

  it('açılan hesap kırmızı, yalnız parolası bulunan sarı, kilitlenen yeşil', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[0]!.cells.map((c) => c.mark);
    expect(end(P('puskurtme', 'yok'))).toEqual([null, 'trap', null, 'trap', null, null]);
    expect(end(P('sizan', 'ikinci'))).toEqual([null, null, null, null, 'miss', null]);
    expect(end(P('kaba', 'kilit'))).toEqual([null, null, null, null, 'ok', null]);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('parola-saldirilari', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toMatch(num(ACCOUNTS.length));
      expect(a.kaba!.metin).toContain(WORDS.at(-1)!);
      expect(a.kilit!.metin).toContain(`${LOCK_AFTER}`);
      expect(a.puskurtme!.metin).toContain(SPRAY.at(-1)!);
      expect(a.puskurtme!.metin).toMatch(num(countOf(P('puskurtme', 'kilit'), 'girildi')));
      expect(a.sizan!.metin).toMatch(num(LEAK.length));
      // Hesabın girdileri soruda da aynı sayılarla geçmeli.
      for (const n of [30, 5, 4, 500, 8]) expect(front[lang].cozumluSoru.soru).toMatch(num(n));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const windows = (8 * 60) / 30;
      const each = windows * 4;
      const total = (each * 500).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
      expect(steps).toMatch(num(windows));
      for (const text of [steps, front[lang].cozumluSoru.cevap]) {
        expect(text).toMatch(num(each));
        expect(text).toContain(total);
      }
    }
  });
});
