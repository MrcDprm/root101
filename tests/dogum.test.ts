import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { dogumLabTexts } from '../src/i18n/dogum-deney.ts';
import { ALL_PARAMS, dogumDef, expectedTries, foundOf, frame, hexBits, LESSON_STAGES, simulate, topBits, triesOf, WINDOW, type Params } from '../src/lib/dogum.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '17-hash-imza';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Doğum günü saldırısı',
  folder: 'dogum-gunu-saldirisi',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: dogumDef,
  texts: dogumLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['hepsiyle karşılaştırılır', '2 üzeri 128', 'Çarpışan çiftin', '256 bit'],
    en: ['compared with all earlier', '2 to the 128', 'colliding pair', '256 bits'],
  },
});

const P = (cikti: Params['cikti'], arama: Params['arama']): Params => ({ cikti, arama });
// Node crypto ile bağımsız hesap: SHA-256'nın ilk b biti.
const top = (m: string, b: number) => createHash('sha256').update(m).digest().readUInt16BE(0) >> (16 - b);

describe('Doğum günü saldırısı değerleri', () => {
  it('ilk bitler Node crypto ile aynı', () => {
    for (const m of ['190 TL', '990 TL #7', '190 TL #61']) for (const b of [8, 12] as const) expect(topBits(m, b)).toBe(top(m, b));
  });

  it('benzetim bulduğu eşleşmede durur ve ondan önce eşleşme yoktur', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      expect(s.slice(0, -1).every((x) => x.match === null)).toBe(true);
      const f = s.at(-1)!;
      expect(top(f.m, p.cikti)).toBe(top(f.match!, p.cikti));
      if (p.arama === 'carpisma') expect(f.m.slice(0, 6)).not.toBe(f.match!.slice(0, 6));
    }
    expect(ALL_PARAMS.map(triesOf)).toEqual([14, 332, 121, 4720]);
    expect(ALL_PARAMS.map(expectedTries)).toEqual([28, 256, 113, 4096]);
    expect(ALL_PARAMS.map((p) => [foundOf(p).m, foundOf(p).match, hexBits(foundOf(p).h, p.cikti)])).toEqual([
      ['990 TL #7', '190 TL #2', 'c3'],
      ['990 TL #332', '190 TL', 'f2'],
      ['190 TL #61', '990 TL #8', 'd2f'],
      ['990 TL #4720', '190 TL', 'f21'],
    ]);
  });

  it('sonda eşleşen çift kırmızı; eski eş pencere dışındaysa satırın başına alınır', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows;
    for (const p of ALL_PARAMS) {
      const rows = end(p);
      expect(rows[1]!.cells).toHaveLength(WINDOW);
      const traps = rows.flatMap((r) => r.cells).filter((c) => c.mark === 'trap');
      expect(traps).toHaveLength(2);
    }
    // 12 bit çarpışmada 990 TL #8, 990 TL satırının son sekizinde değil; başa sabitlenir.
    const row = end(P(12, 'carpisma'))[1]!.cells;
    expect([row[0]!.text, row[0]!.mark]).toEqual(['d2f', 'trap']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('dogum-gunu-saldirisi', UNIT, COURSE);
    const ids = ['carpisma', 'ikinci', 'uzun-carpisma', 'uzun-ikinci'] as const;
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      ALL_PARAMS.forEach((p, i) => {
        const t = a[ids[i]!]!.metin;
        expect(t).toMatch(num(triesOf(p)));
        expect(t).toMatch(num(expectedTries(p)));
        expect(t).toContain(hexBits(foundOf(p).h, p.cikti));
        if (p.arama === 'carpisma') for (const m of [foundOf(p).m, foundOf(p).match!]) expect(t).toContain(m);
      });
      expect(front[lang].cozumluSoru.cevap).toMatch(lang === 'tr' ? '4,3 milyar' : '4.3 billion');
    }
    expect(2 ** 32 / 1e8).toBeCloseTo(43, 0);
  });
});
