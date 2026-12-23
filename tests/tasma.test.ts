import { describe, expect, it } from 'vitest';
import { saldiriSceneTexts } from '../src/i18n/saldiri-sahne.ts';
import { tasmaLabTexts } from '../src/i18n/tasma-deney.ts';
import { ALL_PARAMS, BASE, BUFFER, CALLER, CANARY, copied, frame, layoutOf, LESSON_STAGES, LIMIT, outcomeOf, RETURN, simulate, tasmaDef, TEXT, valueAt, WORD, wordOf, type Params } from '../src/lib/tasma.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '20-saldirilar-savunma';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Tampon taşması',
  folder: 'tampon-tasmasi',
  unit: UNIT,
  course: COURSE,
  scene: saldiriSceneTexts,
  def: tasmaDef,
  texts: tasmaLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['dönüş adresi', 'değerinin değiştiği', 'boyunu aşan veriyi yazmamak', 'her açılışta'],
    en: ['return address', 'found changed', 'more than the buffer holds', 'at every start'],
  },
});

const P = (koruma: Params['koruma'], girdi: Params['girdi']): Params => ({ koruma, girdi });

describe('Tampon taşması değerleri', () => {
  it('kısa girdi her korumada zararsız; uzun girdi ezer, durdurulur ya da kesilir', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['normal', 'ezildi', 'normal', 'durdu', 'normal', 'kesildi']);
    expect(TEXT.kisa).toHaveLength(8);
    expect(TEXT.uzun).toHaveLength(28);
    expect(ALL_PARAMS.map(copied)).toEqual([8, 28, 8, 28, 8, 16]);
  });

  it('sözcükler ilk baytı en düşük bayt sayarak okunur; ezilen yerler elle hesaplanan değerlerde', () => {
    expect(wordOf('AAAA')).toBe('41414141');
    // m 6d, e 65, r 72, h 68.
    expect(wordOf('merh')).toBe('6872656d');
    expect([valueAt(P('yok', 'uzun'), 'taban'), valueAt(P('yok', 'uzun'), 'donus'), valueAt(P('yok', 'uzun'), 'cagiran')]).toEqual(Array(3).fill('41414141'));
    expect([valueAt(P('sinir', 'uzun'), 'taban'), valueAt(P('sinir', 'uzun'), 'donus'), valueAt(P('sinir', 'uzun'), 'cagiran')]).toEqual([BASE, RETURN, CALLER]);
    expect([valueAt(P('kanarya', 'kisa'), 'kanarya'), valueAt(P('kanarya', 'uzun'), 'kanarya')]).toEqual([CANARY, '41414141']);
    // Kanarya, dönüş adresine giden yolun üstündedir.
    const l = layoutOf(P('kanarya', 'uzun'));
    expect(l.filter((x) => x === 'tampon')).toHaveLength(BUFFER / WORD);
    expect(l.indexOf('kanarya')).toBeLessThan(l.indexOf('donus'));
  });

  it('ezilen dönüş adresi kırmızı; sınır denetiminde tampon dışına yazılmaz', () => {
    const marks = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[1]!.cells.map((c) => c.mark);
    expect(marks(P('yok', 'uzun'))).toEqual([null, null, null, null, 'miss', 'trap', 'miss']);
    expect(marks(P('kanarya', 'uzun'))).toEqual([null, null, null, null, 'miss', 'miss', 'trap']);
    expect(marks(P('sinir', 'uzun'))).toEqual(Array(7).fill(null));
    expect(simulate(P('sinir', 'uzun')).at(-1)!.words.slice(4)).toEqual([null, null, null]);
    expect(frame({ id: 'x', show: 'calisma', p: P('yok', 'uzun') }, 1).trace.items.at(-1)!.mark).toBe('trap');
    const guarded = frame({ id: 'x', show: 'calisma', p: P('kanarya', 'uzun') }, 1);
    expect(guarded.trace.items.at(-1)!.mark).toBe('ok');
    expect(guarded.mmu).toMatchObject({ hit: 1, mark: 'miss' });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('tampon-tasmasi', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toMatch(num(BUFFER));
      expect(a.kurulum!.metin).toMatch(num(LIMIT));
      expect(a.kurulum!.metin).toContain(RETURN);
      expect(a.kisa!.metin).toMatch(num(TEXT.kisa.length));
      expect(a.uzun!.metin).toContain(valueAt(P('yok', 'uzun'), 'donus'));
      expect(a.kanarya!.metin).toContain(CANARY);
      expect(a.sinir!.metin).toMatch(num(copied(P('sinir', 'uzun'))));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const start = 24 + WORD;
      expect(steps).toMatch(num(start));
      expect(steps).toMatch(num(start + WORD));
      expect(steps).toMatch(num(26 - 24));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(start + WORD));
    }
  });
});
