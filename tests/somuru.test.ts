import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { somuruLabTexts } from '../src/i18n/somuru-deney.ts';
import { somuruSceneTexts } from '../src/i18n/somuru-sahne.ts';
import { ALL_PARAMS, allows, EVIDENCE, frame, LESSON_STAGES, outcomeOf, PAYLOAD_PORT, SERVICE_PORT, simulate, somuruDef, TARGET, VERSION, type Params } from '../src/lib/somuru.ts';
import { frameTexts, memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '23-somuru';
const COURSE = 'sizma';
memTopicTests({
  name: 'Sömürü kavramları',
  folder: 'somuru-kavramlari',
  unit: UNIT,
  course: COURSE,
  scene: somuruSceneTexts,
  def: somuruDef,
  texts: somuruLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['hedefte çalışan parça', 'hedefin kendisi', 'yine de rapora', 'zararsız komut'],
    en: ['runs once the flaw', 'target itself', 'Still write', 'harmless command'],
  },
});

const P = (onlem: Params['onlem'], yuk: Params['yuk']): Params => ({ onlem, yuk });

describe('Sömürü kavramları değerleri', () => {
  it('gelen trafiği süzen duvar yalnız dinleyen yükü keser; yama ikisini de', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['baglandi', 'baglandi', 'engellendi', 'baglandi', 'engellendi', 'engellendi', 'calismadi', 'calismadi']);
    // Web portu her ayarda açıktır, sömürü kodu hep ulaşır.
    for (const p of ALL_PARAMS) expect(allows(p, 'gelen', SERVICE_PORT)).toBe(true);
    // Yamalı hedefte duvar hiçbir şeyi süzmez; sonucu değiştiren yalnız yamadır.
    expect(allows(P('yama', 'geri'), 'giden', PAYLOAD_PORT.geri)).toBe(true);
    expect(simulate(P('yama', 'geri'))).toEqual(['surum', 'gonder', 'rapor']);
  });

  it('bağlantı kesilse de zafiyet tetiklenmiş görünür ve rapor sarı kalır', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    const cut = end(P('ikisi', 'geri'));
    expect(cut.memory.rows[0]!.cells[0]!).toMatchObject({ text: { key: 'somuru.hal.tetiklendi' }, mark: 'trap' });
    expect(cut.memory.rows[2]!.cells[0]!).toMatchObject({ text: { key: 'somuru.bag.dustu.giden' }, mark: 'ok' });
    expect(cut.trace.items.at(-1)!.mark).toBe('miss');
    expect(end(P('yama', 'geri')).memory.rows[0]!.cells[0]!).toMatchObject({ text: { key: 'somuru.hal.kapali' }, mark: 'ok' });
    expect(end(P('gelen', 'geri')).trace.items.at(-1)!.mark).toBe('trap');
    const patch = (p: Params, k: number) => frame({ id: 'x', show: 'calisma', p }, k / simulate(p).length).trace.stats[0];
    expect([patch(P('gelen', 'geri'), 1), patch(P('gelen', 'geri'), 2), patch(P('yama', 'geri'), 2), patch(P('yama', 'geri'), 3)]).toEqual(['bilinmiyor', 'acik', 'bilinmiyor', 'kapali'].map((x) => ({ key: `somuru.sayac.${x}` })));
  });

  it('yama raporda doğrulanana kadar hiçbir kutu yamadan söz etmez', () => {
    const at = (k: number) => frame({ id: 'x', show: 'calisma', p: P('yama', 'geri') }, k / 3);
    for (const k of [1, 2]) expect(at(k).mmu.note).toEqual({ key: 'somuru.not.yok' });
    expect(at(2).memory.rows[0]!.cells[0]!).toMatchObject({ text: { key: 'somuru.hal.olmadi' }, mark: null });
    expect(at(3).mmu.note).toEqual({ key: 'somuru.not.yama' });
    // Raporun dayandığı kanıt her sonuçta yazar.
    for (const p of ALL_PARAMS) expect(frame({ id: 'x', show: 'calisma', p }, 1).addr.fields[0]!.value).toBe(EVIDENCE[outcomeOf(p)]);
  });

  it('sürüm numarası Türkçe sahnede ve adım metinlerinde virgülle yazılmaz', () => {
    const first = frame({ id: 'x', show: 'calisma', p: P('yok', 'geri') }, 1 / 5);
    const tr = frameTexts(first, 'tr', somuruSceneTexts).filter((t) => t.includes('Depo'));
    expect(tr.length).toBeGreaterThan(1);
    for (const t of tr) expect(t).toContain(VERSION);
    const s = somuruLabTexts.tr;
    const text = localNumbers(renderText(somuruDef.experiment(P('yama', 'geri'), 'd-').texts[0]!, s.steps, s.names, s.and).metin, 'tr');
    expect(text.split(VERSION)).toHaveLength(3);
  });

  it('karar veren duvar satırı bağlantının yönüne uyar', () => {
    const at = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 4 / 5).mmu;
    expect(at(P('gelen', 'dinleyen'))).toMatchObject({ hit: 1, mark: 'ok' });
    expect(at(P('gelen', 'geri'))).toMatchObject({ hit: 2, mark: 'trap' });
    expect(at(P('ikisi', 'geri')).rows[2]![2]).toEqual({ key: 'somuru.red' });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('somuru-kavramlari', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(TARGET);
      expect(a.kurulum!.metin).toContain(VERSION);
      expect(a.kurulum!.metin).toMatch(num(SERVICE_PORT));
      expect(a.dinleyen!.metin).toMatch(num(PAYLOAD_PORT.dinleyen));
      expect(a.geri!.metin).toMatch(num(PAYLOAD_PORT.geri));
      // Hesabın girdileri soruda da aynı sayılarla geçmeli.
      for (const n of [12, 5, 3]) expect(front[lang].cozumluSoru.soru).toMatch(num(n));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const real = 12 - 5;
      for (const n of [real, real - 3]) {
        expect(steps).toMatch(num(n));
        expect(front[lang].cozumluSoru.cevap).toMatch(num(n));
      }
    }
  });
});
