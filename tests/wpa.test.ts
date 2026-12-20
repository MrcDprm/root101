import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { wpaLabTexts } from '../src/i18n/wpa-deney.ts';
import { ALL_PARAMS, DICTIONARY, foundAt, frame, LESSON_STAGES, micOf, outcomeOf, PASSWORDS, simulate, SSID, wpaDef, type Params } from '../src/lib/wpa.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Kablosuz güvenlik',
  folder: 'kablosuz-guvenlik',
  unit: UNIT,
  course: COURSE,
  scene: agGuvenligiSceneTexts,
  def: wpaDef,
  texts: wpaLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['sınamaya yettiği', 'çevrimdışı parola', 'tek tek denediği', 'kurumsal'],
    en: ['enough to check a guess', 'Offline password guessing', 'one by one', 'Enterprise'],
  },
});

const P = (protokol: Params['protokol'], parola: Params['parola']): Params => ({ protokol, parola });

describe('Kablosuz güvenlik değerleri', () => {
  it('MIC yalnız doğru parolada tutar; zayıf parola 4. tahminde bulunur, güçlü parola sözlükte yok', () => {
    const target = micOf(PASSWORDS.zayif);
    expect(DICTIONARY.filter((w) => micOf(w) === target)).toEqual([PASSWORDS.zayif]);
    expect(DICTIONARY.some((w) => micOf(w) === micOf(PASSWORDS.guclu))).toBe(false);
    expect(ALL_PARAMS.map(foundAt)).toEqual([3, null, 3, null]);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['kirildi', 'dayandi', 'cevrimici', 'dayandi']);
    expect(ALL_PARAMS.map((p) => simulate(p).length)).toEqual([5, 6, 5, 6]);
  });

  it('WPA2’de bulunan parola kırmızı, WPA3’te sarı; WPA3’te yakalanan alanlar sınamaya yaramaz', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('wpa2', 'zayif')).memory.rows[2]!.cells[1]!).toMatchObject({ text: PASSWORDS.zayif, mark: 'trap' });
    expect(end(P('wpa3', 'zayif')).memory.rows[2]!.cells[1]!).toMatchObject({ text: PASSWORDS.zayif, mark: 'miss' });
    expect(end(P('wpa2', 'guclu')).memory.rows[2]!.cells[1]!.text).toEqual({ key: 'wpa.gizli' });
    expect(end(P('wpa3', 'zayif')).mmu.rows.every((r) => JSON.stringify(r[2]) === JSON.stringify({ key: 'wpa.hayir' }))).toBe(true);
    expect(end(P('wpa2', 'zayif')).addr.fields.map((f) => f.value)).toEqual([micOf(PASSWORDS.zayif), micOf(PASSWORDS.zayif)]);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('kablosuz-guvenlik', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(SSID);
      expect(a.kurulum!.metin).toContain(PASSWORDS.zayif);
      expect(a.kirildi!.metin).toContain(micOf(PASSWORDS.zayif));
      expect(a.guclu!.metin).toContain(PASSWORDS.guclu);
      expect(a.guclu!.metin).toContain(micOf(PASSWORDS.guclu));
      expect(a.wpa3!.metin).toContain(PASSWORDS.zayif);
      // 10 milyon / 500 bin = 20 saniye; 10 milyon / 5 = 2 milyon saniye, yaklaşık 23 gün.
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const words = 10_000_000;
      expect(steps).toMatch(num(words / 500_000));
      expect(steps).toContain((words / 5).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US'));
      expect(steps).toMatch(num(Math.round(words / 5 / 86_400)));
      expect(front[lang].cozumluSoru.cevap).toMatch(/20 .*23/);
    }
  });
});
