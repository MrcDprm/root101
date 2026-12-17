import { describe, expect, it } from 'vitest';
import { korumaLabTexts } from '../src/i18n/koruma-deney.ts';
import { ALL_PARAMS, areaAt, AREAS, BASES, BUFFER, hex, INPUT, korumaDef, SPACE, LESSON_STAGES, outcome, permOf, REGION, returnOf, simulate, TARGET, type Params } from '../src/lib/koruma.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

memTopicTests({
  name: 'Bellek koruması',
  folder: 'bellek-korumasi',
  def: korumaDef,
  texts: korumaLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['X izni olmayan', 'rastgele adreslere', 'kod parçalarını zincirler', 'hiçbir bölgede'],
    en: ['without X', 'at random addresses', 'chains pieces of code', 'in no region'],
  },
});

const P = (nx: Params['nx'], aslr: Params['aslr']): Params => ({ nx, aslr });

describe('Bellek koruması değerleri', () => {
  it('saldırı yalnız iki koruma da kapalıyken başarılı olur', () => {
    expect(outcome(P('yok', 'yok'))).toBe('basari');
    expect(outcome(P('var', 'yok'))).toBe('nx');
    expect(outcome(P('yok', 'var'))).toBe('cokme');
    expect(outcome(P('var', 'var'))).toBe('cokme');
  });

  it('taşma dönüş adresini tamponun hemen üstünde ezer; bölgeler üst üste binmez; NX açıkken yalnız kod çalıştırılabilir', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      expect(s[1]!.addr).toBe(BASES[p.aslr].yigin + BUFFER);
      // Tampondan taşan baytlar tam olarak bir adres kadardır: 16 bitlik adres alanında iki bayt.
      expect(INPUT - BUFFER).toBe(Math.log2(SPACE) / 8);
      // Dönüşte işlemci girdideki adrese atlar; ASLR açıkken de saldırgan aynı adresi yazar.
      expect(s[2]!.addr).toBe(TARGET);
      expect(areaAt(p, returnOf(p))).toBe('kod');
      const starts = AREAS.map((a) => BASES[p.aslr][a]).sort((x, y) => x - y);
      starts.slice(1).forEach((x, i) => expect(x).toBeGreaterThanOrEqual(starts[i]! + REGION));
      for (const a of AREAS) expect(permOf(a, p.nx).endsWith('X')).toBe(a === 'kod' || p.nx === 'yok');
    }
    expect(areaAt(P('yok', 'var'), TARGET)).toBeNull();
    expect(hex(0x7f00)).toBe('0x7F00');
  });

  it('adım metinlerindeki adresler benzetimden gelir', () => {
    const { front } = readLesson('bellek-korumasi');
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const v of [hex(BASES.yok.yigin), hex(returnOf(P('yok', 'yok'))), String(INPUT), String(BUFFER)]) expect(a.kurulum!.metin).toContain(v);
      expect(a.saldiri!.metin).toContain(hex(TARGET));
      expect(a.nx!.metin).toContain(permOf('yigin', 'var'));
      expect(a.aslr!.metin).toContain(hex(BASES.var.yigin));
      expect(a.aslr!.metin).toContain(hex(TARGET));
    }
  });
});
