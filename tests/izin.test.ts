import { describe, expect, it } from 'vitest';
import { fsSceneTexts } from '../src/i18n/dosya-sahne.ts';
import { izinLabTexts } from '../src/i18n/izin-deney.ts';
import { ALL_PARAMS, bitOn, classOf, izinDef, LESSON_STAGES, rightsOf, shadowed, simulate, symbolic, type Params } from '../src/lib/izin.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '13-dosya-sistemi';
memTopicTests({
  name: 'Dosya izinleri',
  folder: 'dosya-izinleri',
  unit: UNIT,
  scene: fsSceneTexts,
  def: izinDef,
  texts: izinLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Yalnız okuma, r--', 'grup bitlerine', 'içinden geçmeyi', 'Hiçbirini'],
    en: ['Read only, r--', 'group bits', 'Passing through', 'None'],
  },
});

const P = (kullanici: Params['kullanici'], mod: Params['mod']): Params => ({ kullanici, mod });

describe('Dosya izinleri değerleri', () => {
  it('sekizli mod ve harfli yazılış', () => {
    expect(symbolic('640')).toBe('rw-r-----');
    expect(symbolic('604')).toBe('rw----r--');
    expect(symbolic('755')).toBe('rwxr-xr-x');
    expect(symbolic('754')).toBe('rwxr-xr--');
    expect(bitOn('100', 'sahip', 'x')).toBe(true);
    expect(bitOn('100', 'sahip', 'r')).toBe(false);
  });

  it('sınıf seçimi: sahip, grup üyesi, diğer', () => {
    expect(classOf('ayse')).toBe('sahip');
    expect(classOf('ali')).toBe('grup');
    expect(classOf('can')).toBe('diger');
  });

  it('elle hesaplanan izinler; sınıflar toplanmaz', () => {
    expect(rightsOf(P('ayse', '640'))).toBe('rw-');
    expect(rightsOf(P('ali', '640'))).toBe('r--');
    expect(rightsOf(P('can', '640'))).toBe('---');
    expect(rightsOf(P('ali', '604'))).toBe('---');
    expect(rightsOf(P('can', '604'))).toBe('r--');
    expect(rightsOf(P('ali', '755'))).toBe('r-x');
    // Diğerlerine açık olup grup üyesine kapalı olan tek durum.
    expect(ALL_PARAMS.filter((p) => shadowed(p).length > 0)).toEqual([P('ali', '604')]);
    expect(shadowed(P('ali', '604'))).toEqual(['r']);
  });

  it('her adım yalnız kullanıcının sınıfının bitine bakar', () => {
    for (const p of ALL_PARAMS) for (const s of simulate(p)) expect(s.ok).toBe(bitOn(p.mod, classOf(p.kullanici), s.op));
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('dosya-izinleri', UNIT);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(symbolic('640'));
      expect(a.sahip!.metin).toContain(rightsOf(P('ayse', '640')));
      expect(a.grup!.metin).toContain(rightsOf(P('ali', '640')));
      expect(a.sira!.metin).toMatch(num(604));
      const c = front[lang].cozumluSoru.cevap;
      expect(c).toContain(`ayse ${symbolic('754').slice(0, 3)}`);
      expect(c).toContain(`ali ${symbolic('754').slice(3, 6)}`);
      expect(c).toContain(`can ${symbolic('754').slice(6)}`);
    }
  });
});
