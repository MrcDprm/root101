import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { egriLabTexts } from '../src/i18n/egri-deney.ts';
import { add, ALL_PARAMS, BASE, egriDef, frame, LESSON_STAGES, multiples, nth, onCurve, ops, ORDER, simulate, walk, type Params } from '../src/lib/egri.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '16-asimetrik';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Eliptik eğri kriptografisi',
  folder: 'eliptik-egri',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: egriDef,
  texts: egriLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['kP, yani', '4 işlem', 'hızlı bir geri yol', '3072'],
    en: ['kP, P added', '4 steps', 'fast way back', '3072'],
  },
});

const P = (yontem: Params['yontem'], k: Params['k']): Params => ({ yontem, k });

describe('Eliptik eğri değerleri', () => {
  it('elle hesaplanan noktalar; her kat eğrinin üstünde, P 19 adımda başa döner', () => {
    expect(nth(2)).toEqual([6, 3]);
    expect(nth(11)).toEqual([13, 10]);
    expect(nth(16)).toEqual([10, 11]);
    expect(ORDER).toBe(19);
    for (const q of multiples().slice(0, ORDER - 1)) expect(onCurve(q!)).toBe(true);
    expect(add(nth(18), BASE)).toBeNull();
  });

  it('iki yöntem aynı noktaya varır; ikiye katlayıp eklemek bit sayısıyla büyür', () => {
    for (const p of ALL_PARAMS) {
      expect(walk(p).at(-1)).toEqual(nth(p.k));
      // Benzetimin yazdığı her kat, adım gerçekten uygulanınca çıkan noktadır.
      walk(p).forEach((q, i) => expect(q).toEqual(nth(simulate(p)[i]!.to)));
    }
    expect(ALL_PARAMS.map(ops)).toEqual([10, 15, 5, 4]);
    expect(simulate(P('katla', 11)).map((s) => s.to)).toEqual([2, 4, 5, 10, 11]);
  });

  it('adım metinleri benzetimle uyumlu', () => {
    const { front } = readLesson('eliptik-egri', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toMatch(num(ORDER));
      for (const x of [...nth(11)!, ops(P('tek', 11))]) expect(a.tek!.metin).toMatch(num(x));
      expect(a.katla!.metin).toContain(simulate(P('katla', 11)).map((s) => `${s.to}P`).slice(0, -1).join(', '));
      expect(a.katla!.metin).toMatch(num(ops(P('katla', 11))));
      for (const x of [...nth(16)!, ops(P('tek', 16))]) expect(a.buyuk!.metin).toMatch(num(x));
      for (const x of nth(2)!) expect(front[lang].cozumluSoru.cevap).toMatch(num(x));
    }
  });

  it('sonda hedef kat yeşil çerçeveli ve kendi renginde, başka hücre işaretli değil', () => {
    for (const p of ALL_PARAMS) {
      const cells = frame({ id: 'x', show: 'calisma', p }, 1).memory.rows.flatMap((r) => r.cells);
      const target = cells[p.k - 1]!;
      expect(target.mark).toBe('ok');
      expect(target.owner).toBe(3);
      expect(cells.filter((c) => c.mark !== null)).toHaveLength(1);
    }
  });
});
