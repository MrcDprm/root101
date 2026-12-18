import { describe, expect, it } from 'vitest';
import { fsSceneTexts } from '../src/i18n/dosya-sahne.ts';
import { ayricalikLabTexts } from '../src/i18n/ayricalik-deney.ts';
import { ALL_PARAMS, ayricalikDef, canRead, effectiveOf, FILES, LESSON_STAGES, readCount, RUNNER, simulate, type Params } from '../src/lib/ayricalik.ts';
import { symbolic } from '../src/lib/izin.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '13-dosya-sistemi';
memTopicTests({
  name: 'Kullanıcılar ve ayrıcalıklar',
  folder: 'kullanicilar-ayricaliklar',
  unit: UNIT,
  scene: fsSceneTexts,
  def: ayricalikDef,
  texts: ayricalikLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['etkin kullanıcısı', 'sahibinin kimliğiyle', 'gereken yetkiyle', 'Etkin kullanıcı ayse'],
    en: ['effective user of', 'as the file owner', 'only the rights it needs', 'effective user was ayse'],
  },
});

const P = (setuid: Params['setuid'], sahip: Params['sahip']): Params => ({ setuid, sahip });
const names = (p: Params) => simulate(p).filter((s) => s.ok).map((s) => s.file.name);

describe('Kullanıcılar ve ayrıcalıklar değerleri', () => {
  it('etkin kullanıcı: setuid kapalıyken çalıştıran, açıkken programın sahibi', () => {
    expect(effectiveOf(P('yok', 'root'))).toBe(RUNNER);
    expect(effectiveOf(P('yok', 'ayse'))).toBe(RUNNER);
    expect(effectiveOf(P('var', 'root'))).toBe('root');
    expect(effectiveOf(P('var', 'ayse'))).toBe('ayse');
  });

  it('elle hesaplanan okumalar; root denetime takılmaz, ayse olarak ali kendi dosyasını kaybeder', () => {
    expect(names(P('yok', 'root'))).toEqual(['plan.md']);
    expect(names(P('yok', 'ayse'))).toEqual(['plan.md']);
    expect(names(P('var', 'root'))).toEqual(['shadow', 'not.txt', 'plan.md']);
    expect(names(P('var', 'ayse'))).toEqual(['not.txt']);
    expect(simulate(P('var', 'root')).every((s) => s.why === 'root')).toBe(true);
  });

  it('root dışında okuma yalnız sahip bitine bağlı; dosyalar başkalarına kapalı', () => {
    for (const f of FILES) {
      expect(symbolic(f.mode).slice(6)).toBe('---');
      expect(canRead(f.owner, f).ok).toBe(true);
      for (const u of ['ayse', 'ali'].filter((x) => x !== f.owner)) expect(canRead(u, f).ok).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('kullanicilar-ayricaliklar', UNIT);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const id of ['normal', 'setuid', 'sahip'] as const) expect(a[id]!.metin).toMatch(num(readCount(LESSON_STAGES.find((s) => s.id === id)!.p)));
      expect(front[lang].cozumluSoru.soru).toContain('rwsr-xr-x');
    }
  });
});
