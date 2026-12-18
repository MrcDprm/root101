import { describe, expect, it } from 'vitest';
import { fsSceneTexts } from '../src/i18n/dosya-sahne.ts';
import { gunlukLabTexts } from '../src/i18n/gunluk-deney.ts';
import { ALL_PARAMS, crashAfter, gunlukDef, LESSON_STAGES, outcomeOf, simulate, WRITES, writesOf, type Params } from '../src/lib/gunluk.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '13-dosya-sistemi';
memTopicTests({
  name: 'Günlüklü dosya sistemi',
  folder: 'gunluklu-dosya-sistemi',
  unit: UNIT,
  scene: fsSceneTexts,
  def: gunlukDef,
  texts: gunlukLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['TxE günlüğe', 'çöp veri gösterir', 'çöpü göstermesin', 'İşlem atıldı'],
    en: ['TxE hits', 'shows junk data', 'never points to junk', 'dropped, old state'],
  },
});

const P = (mod: Params['mod'], cokme: Params['cokme']): Params => ({ mod, cokme });

describe('Günlüklü dosya sistemi değerleri', () => {
  it('elle hesaplanan sonuçlar', () => {
    const want: Record<string, string> = {
      'yok yok': 'yeni', 'yok erken': 'fsck', 'yok gec': 'cop',
      'meta yok': 'yeni', 'meta erken': 'eski', 'meta gec': 'yeni',
      'tam yok': 'yeni', 'tam erken': 'eski', 'tam gec': 'yeni',
    };
    for (const p of ALL_PARAMS) expect(outcomeOf(p), `${p.mod} ${p.cokme}`).toBe(want[`${p.mod} ${p.cokme}`]);
  });

  it('günlükte çökme hep kesinleşmeden önce ya da sonra; erken kesinleşmeyi görmez, geç görür', () => {
    for (const mod of ['meta', 'tam'] as const) {
      const txe = WRITES[mod].findIndex((w) => w.rec === 'TxE');
      expect(crashAfter(P(mod, 'erken'))).toBe(txe);
      expect(simulate(P(mod, 'erken')).at(-1)!.action).toBe('at');
      expect(simulate(P(mod, 'gec')).at(-1)!.action).toBe('oynat');
      // Geç çökmede yerine yazmanın en az biri yarıda kalır; kurtarma onu tamamlar.
      const before = simulate(P(mod, 'gec')).filter((s) => s.kind === 'yaz').at(-1)!.state.place;
      expect(Object.values(before)).toContain('eski');
    }
    // Sıralı günlükte veri günlüğe hiç girmez ve kesinleşmeden önce yerine yazılır.
    expect(WRITES.meta.some((w) => w.rec === 'D' && w.where === 'gunluk')).toBe(false);
    expect(WRITES.meta.findIndex((w) => w.rec === 'D')).toBeLessThan(WRITES.meta.findIndex((w) => w.rec === 'TxE'));
    // Çökme yoksa çökme ve kurtarma adımı yok.
    for (const mod of ['yok', 'meta', 'tam'] as const) expect(simulate(P(mod, 'yok')).every((s) => s.kind === 'yaz')).toBe(true);
  });

  it('fsck sızan bloğu boşaltır, çöp veriyi göremez', () => {
    const leak = simulate(P('yok', 'erken'));
    expect(leak.find((s) => s.kind === 'cokme')!.state.place).toEqual({ B: 'yeni', I: 'eski', D: 'eski' });
    expect(leak.at(-1)!.state.place).toEqual({ B: 'eski', I: 'eski', D: 'eski' });
    const junk = simulate(P('yok', 'gec'));
    expect(junk.at(-1)!.state.place).toEqual(junk.find((s) => s.kind === 'cokme')!.state.place);
    const end = (p: Params) => gunlukDef.frame({ id: 'deney', show: 'calisma', p }, 1);
    expect(end(P('yok', 'erken')).addr.mark).toBe('ok');
    expect(end(P('yok', 'gec')).addr.mark).toBe('trap');
  });

  it('çözümlü sorudaki yazma sayıları', () => {
    expect(WRITES.tam.length).toBe(8);
    expect(WRITES.meta.length).toBe(7);
    const { front } = readLesson('gunluklu-dosya-sistemi', UNIT);
    for (const lang of ['tr', 'en'] as const) {
      expect(front[lang].cozumluSoru.cevap).toMatch(num(8));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(7));
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    const { front } = readLesson('gunluklu-dosya-sistemi', UNIT);
    const st = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.gunluksuz!.metin).toMatch(num(writesOf(st('gunluksuz')).yer));
      expect(a.erken!.metin).toMatch(num(writesOf(st('erken')).gunluk));
      expect(a.gec!.metin).toMatch(num(writesOf(st('gec')).gunluk));
      expect(a.gec!.metin).toMatch(num(writesOf(st('gec')).yer));
      expect(a.meta!.metin).toMatch(num(writesOf(st('meta')).gunluk));
      expect(a.meta!.metin).toMatch(num(writesOf(st('meta')).yer));
    }
  });
});
