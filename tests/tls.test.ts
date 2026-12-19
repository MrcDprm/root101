import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { tlsLabTexts } from '../src/i18n/tls-deney.ts';
import { ALL_PARAMS, certPlain, dataTime, frame, handshakeCount, LESSON_STAGES, plainCount, roundTrips, simulate, tlsDef, type Params } from '../src/lib/tls.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '18-guvenli-iletisim';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'TLS el sıkışması',
  folder: 'tls',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: tlsDef,
  texts: tlsLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['anahtar payını ilk', 'yeniden yollanabilir', 'sertifikasını', 'geçici Diffie-Hellman'],
    en: ['key share in the first', 'sent again', 'server certificate', 'Diffie-Hellman made fresh'],
  },
});

const P = (surum: Params['surum'], baglanti: Params['baglanti']): Params => ({ surum, baglanti });

describe('TLS el sıkışması değerleri', () => {
  it('ilk verinin anı ve gidiş dönüş sayısı', () => {
    expect(ALL_PARAMS.map(dataTime)).toEqual([100, 50, 50, 0]);
    expect(ALL_PARAMS.map(roundTrips)).toEqual([2, 1, 1, 0]);
    expect(ALL_PARAMS.map((p) => simulate(p).length)).toEqual([11, 7, 8, 7]);
    expect(plainCount(P('12', 'ilk'))).toBe(8);
    expect(handshakeCount(P('12', 'ilk'))).toBe(10);
    expect([certPlain(P('12', 'ilk')), certPlain(P('13', 'ilk'))]).toEqual([true, false]);
  });

  it('mesajlar zamanda geriye gitmez; her taraf bir öncekinin cevabından önce yollamaz', () => {
    for (const p of ALL_PARAMS) {
      const s = simulate(p);
      for (let i = 1; i < s.length; i++) expect(s[i]!.t).toBeGreaterThanOrEqual(s[i - 1]!.t);
      // Taraf değişince yeni uçuş, öncekinin varışından önce çıkamaz.
      for (let i = 1; i < s.length; i++) if (s[i]!.from !== s[i - 1]!.from) expect(s[i]!.t).toBeGreaterThanOrEqual(s[i - 1]!.t + 25);
    }
  });

  it('veri sonda yeşil, 0-RTT verisi sarı; zaman ekseninde ilk mesaj ve kalan sayısı', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('12', 'ilk')).trace.items.at(-1)!.mark).toBe('ok');
    expect(end(P('13', 'yeniden')).trace.items[1]!.mark).toBe('miss');
    expect(end(P('12', 'ilk')).memory.rows[1]!.cells.map((c) => c.text)).toEqual(['', 'SH +3', '', 'CCS +1', '']);
    // Veri, aynı yuvadaki Finished ile birlikte de görünür; bitince yeşil ya da sarıdır.
    expect(end(P('13', 'ilk')).memory.rows[0]!.cells[2]).toMatchObject({ text: { key: 'tls.veriArti', vars: { n: 1 } }, mark: 'ok' });
    expect(end(P('13', 'yeniden')).memory.rows[0]!.cells[0]).toMatchObject({ text: { key: 'tls.veriArti', vars: { n: 1 } }, mark: 'miss' });
    expect(end(P('12', 'ilk')).memory.rows[0]!.cells[4]!.mark).toBe('ok');
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('tls', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of [handshakeCount(P('12', 'ilk')), plainCount(P('12', 'ilk')), dataTime(P('12', 'ilk')), roundTrips(P('12', 'ilk'))]) expect(a.tls12!.metin).toMatch(num(x));
      expect(a.tls13!.metin).toMatch(num(dataTime(P('13', 'ilk'))));
      expect(a.bilet!.metin).toMatch(num(dataTime(P('12', 'yeniden'))));
      expect(a.sifir!.metin).toMatch(num(dataTime(P('13', 'yeniden'))));
      expect(front[lang].cozumluSoru.cevap).toMatch(/240 ms.*160 ms/);
    }
  });
});
