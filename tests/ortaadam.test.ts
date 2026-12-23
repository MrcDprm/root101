import { describe, expect, it } from 'vitest';
import { ortaAdamLabTexts } from '../src/i18n/ortaadam-deney.ts';
import { somuruSceneTexts } from '../src/i18n/somuru-sahne.ts';
import { ALL_PARAMS, BANK_KEY, CIPHER, FORGED, frame, LESSON_STAGES, offeredKey, ortaAdamDef, outcomeOf, SENT, simulate, SITE, TESTER_KEY, type Params } from '../src/lib/ortaadam.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '23-somuru';
const COURSE = 'sizma';
memTopicTests({
  name: 'Ortadaki adam',
  folder: 'ortadaki-adam',
  unit: UNIT,
  course: COURSE,
  scene: somuruSceneTexts,
  def: ortaAdamDef,
  texts: ortaAdamLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['kabul edilecek bir sertifika', 'Yalnız bildiği anahtarı', 'Sitenin adını', 'kapalı bir ortamda'],
    en: ['certificate that the phone accepts', 'only the key it knows', 'name of the site', 'closed place'],
  },
});

const P = (baglanti: Params['baglanti'], sertifika: Params['sertifika']): Params => ({ baglanti, sertifika });

describe('Ortadaki adam değerleri', () => {
  it('açık bağlantı hep okunur; HTTPS yalnız kök yüklüyse, sabit anahtar hiç okunmaz', () => {
    // Sıra: HTTP, HTTPS, sabit anahtar; her biri iletme, tanınmayan, kökü yüklü.
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['okudu', 'okudu', 'okudu', 'sifreli', 'kesildi', 'okudu', 'sifreli', 'kesildi', 'kesildi']);
    expect(offeredKey(P('http', 'kok'))).toBeNull();
    expect(offeredKey(P('https', 'yok'))).toBe(BANK_KEY);
    expect(offeredKey(P('sabit', 'kok'))).toBe(TESTER_KEY);
    expect(BANK_KEY).not.toBe(TESTER_KEY);
  });

  it('kesilen bağlantıda veri yollanmaz, açık bağlantıda sertifika denetlenmez', () => {
    expect(simulate(P('sabit', 'kok'))).toEqual(['konum', 'baglan', 'denetle']);
    expect(simulate(P('http', 'yok'))).toEqual(['konum', 'baglan', 'veri', 'banka']);
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows.map((r) => r.cells[0]!);
    expect(end(P('sabit', 'kok')).map((c) => c.text)).toEqual([{ key: 'ortaadam.yollamadi' }, { key: 'ortaadam.yalnizad', vars: { s: SITE } }, '']);
    expect(end(P('http', 'yok')).map((c) => [c.text, c.mark])).toEqual([[SENT, null], [FORGED, 'trap'], [FORGED, 'trap']]);
    expect(end(P('https', 'yok')).map((c) => [c.text, c.mark])).toEqual([[SENT, null], [{ key: 'ortaadam.sifreli', vars: { s: SITE, c: CIPHER } }, 'ok'], [SENT, 'ok']]);
  });

  it('şifresiz bağlantıda not, iletmeden ya da sertifikadan söz etmez', () => {
    for (const p of ALL_PARAMS) {
      const n = simulate(p).length;
      for (let k = 1; k <= n; k++) expect(frame({ id: 'x', show: 'calisma', p }, k / n).mmu.note).toEqual({ key: `ortaadam.not.${p.baglanti === 'http' ? 'http' : p.sertifika}` });
    }
  });

  it('sabitleyen uygulama kökten sonra anahtarı da sorar', () => {
    const at = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 3 / simulate(p).length).mmu;
    expect(at(P('sabit', 'kok'))).toMatchObject({ hit: 2, mark: 'ok' });
    expect(at(P('sabit', 'kok')).rows.map((r) => r[1])).toEqual([{ key: 'ortaadam.evet' }, { key: 'ortaadam.evet' }, { key: 'ortaadam.hayir' }]);
    // Kök tanınmadıysa bağlantı daha orada kesilir.
    expect(at(P('sabit', 'sahte'))).toMatchObject({ hit: 1, mark: 'ok' });
    expect(at(P('https', 'kok'))).toMatchObject({ hit: 1, mark: 'trap' });
    expect(at(P('https', 'kok')).rows[2]![1]).toEqual({ key: 'ortaadam.bakilmaz' });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('ortadaki-adam', UNIT, COURSE);
    const to = (m: string) => /alici=(\w+)/.exec(m)![1]!;
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(SITE);
      expect(a.kurulum!.metin).toMatch(num(900));
      expect(a.http!.metin).toContain(to(SENT));
      expect(a.http!.metin).toContain(to(FORGED));
      expect(a.kok!.metin).toContain(to(FORGED));
      // Hesabın girdileri soruda da aynı sayılarla geçmeli.
      for (const n of [3, 10]) expect(front[lang].cozumluSoru.soru).toMatch(num(n));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      expect(steps).toMatch(num(3 * 3));
      expect(steps).toMatch(num(3 * 3 * 10));
      for (const text of [steps, front[lang].cozumluSoru.cevap]) expect(text).toMatch(num((3 * 3 * 10) / 60, lang));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(3 * 3));
    }
  });
});
