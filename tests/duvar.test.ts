import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { duvarLabTexts } from '../src/i18n/duvar-deney.ts';
import { ADMIN, ALL_PARAMS, blocked, duvarDef, frame, LESSON_STAGES, openings, OUTSIDE, outcomeOf, simulate, WEB, type Params } from '../src/lib/duvar.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Güvenlik duvarı',
  folder: 'guvenlik-duvari',
  unit: UNIT,
  course: COURSE,
  scene: agGuvenligiSceneTexts,
  def: duvarDef,
  texts: duvarLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['ilk tutan', 'açık kalmasın', 'SSH yasağına', 'Uygulama verisinin'],
    en: ['first rule that matches', 'not left open', 'SSH ban', 'application data'],
  },
});

const P = (sira: Params['sira'], varsayilan: Params['varsayilan']): Params => ({ sira, varsayilan });

describe('Güvenlik duvarı değerleri', () => {
  it('ilk tutan kural uygulanır; ters sırada yöneticinin izni gölgelenir, varsayılan izinde 3389 açık kalır', () => {
    expect(simulate(P('dogru', 'red')).map((x) => [x.rule, x.pass])).toEqual([
      [0, true],
      [1, true],
      [2, false],
      [3, false],
    ]);
    expect(simulate(P('ters', 'red')).map((x) => [x.rule, x.pass])).toEqual([
      [0, true],
      [1, false],
      [1, false],
      [3, false],
    ]);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['dogru', 'acik', 'engel', 'ikisi']);
    expect(openings(P('dogru', 'izin')).map((x) => x.packet.port)).toEqual([3389]);
    expect(blocked(P('ters', 'red')).map((x) => x.packet.port)).toEqual([22]);
    // Ters sırada yöneticiye izin veren 3. kurala hiçbir paket ulaşmaz.
    for (const v of ['red', 'izin'] as const) expect(simulate(P('ters', v)).some((x) => x.rule === 2)).toBe(false);
  });

  it('yanlış geçen kırmızı, yanlış düşen sarı, doğru karar yeşil', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('dogru', 'red')).trace.items.map((x) => x.mark)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect(end(P('ters', 'izin')).trace.items.map((x) => x.mark)).toEqual(['ok', 'miss', 'ok', 'trap']);
    // Yanlış kararlar iş bitince de işaretli kalır.
    expect(end(P('ters', 'izin')).memory.rows[2]!.cells[1]!.mark).toBe('miss');
    expect(end(P('dogru', 'izin')).memory.rows[1]!.cells[3]!.mark).toBe('trap');
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('guvenlik-duvari', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(WEB);
      expect(a.kurulum!.metin).toContain(ADMIN);
      expect(a.dogru!.metin).toContain(OUTSIDE);
      expect(a.ters!.metin).toContain(ADMIN);
      expect(a.acik!.metin).toContain('3389');
      // Çözümlü soru ters sıra ve varsayılan izin: iki karar da yanlış.
      expect(outcomeOf(P('ters', 'izin'))).toBe('ikisi');
      for (const x of [ADMIN, OUTSIDE, '3389']) expect(front[lang].cozumluSoru.soru).toContain(x);
    }
  });
});
