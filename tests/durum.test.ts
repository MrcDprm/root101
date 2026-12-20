import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { durumLabTexts } from '../src/i18n/durum-deney.ts';
import { ALL_PARAMS, ATTACKER, CLIENT, CLIENT_PORT, durumDef, frame, LESSON_STAGES, outcomeOf, simulate, SITE, type Params } from '../src/lib/durum.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Durum tutan güvenlik duvarı',
  folder: 'durum-tutan-guvenlik-duvari',
  unit: UNIT,
  course: COURSE,
  scene: agGuvenligiSceneTexts,
  def: durumDef,
  texts: durumLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Açık bir bağlantıya', 'Cevaplara açılan', 'süresi dolunca', 'dolup taşabilmesi'],
    en: ['open connection', 'open to replies', 'times out', 'fill up'],
  },
});

const P = (tur: Params['tur'], saldiri: Params['saldiri']): Params => ({ tur, saldiri });

describe('Durum tutan güvenlik duvarı değerleri', () => {
  it('meşru paketler her iki duvarda geçer; sahte ACK yalnız durum tutmayan duvardan geçer', () => {
    for (const p of ALL_PARAMS) expect(simulate(p).slice(0, 4).every((x) => x.pass)).toBe(true);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['gecti', 'dustu', 'dustu', 'dustu']);
    // Durumsuzda sahte ACK cevap kuralına, SYN varsayılan redde.
    expect(simulate(P('durumsuz', 'ack')).map((x) => x.row)).toEqual([0, 1, 0, 1, 1]);
    expect(simulate(P('durumsuz', 'syn')).at(-1)!.row).toBe(2);
    // Durumluda bağlantı SYN ile yazılır, ilk cevapla kurulur; saldırganın paketi hiçbir kayda uymaz.
    expect(simulate(P('durumlu', 'ack')).map((x) => x.state)).toEqual(['syn', 'kuruldu', 'kuruldu', 'kuruldu', 'kuruldu']);
    expect(simulate(P('durumlu', 'ack')).at(-1)!.row).toBe(null);
  });

  it('içeri giren saldırı kırmızı, düşen saldırı yeşil; durum tablosu SYN gidince dolar', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('durumsuz', 'ack')).trace.items.at(-1)!.mark).toBe('trap');
    expect(end(P('durumsuz', 'ack')).memory.rows[1]!.cells[4]!.mark).toBe('trap');
    expect(end(P('durumlu', 'ack')).trace.items.at(-1)!.mark).toBe('ok');
    expect(frame({ id: 'x', show: 'calisma', p: P('durumlu', 'ack') }, 0).mmu.rows).toEqual([]);
    expect(end(P('durumlu', 'ack')).mmu.rows[0]!.slice(0, 2)).toEqual([`:${CLIENT_PORT}`, SITE]);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('durum-tutan-guvenlik-duvari', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of [CLIENT, String(CLIENT_PORT), SITE]) expect(a.kurulum!.metin).toContain(x);
      for (const id of ['syn', 'ack'] as const) expect(a[id]!.metin).toContain(ATTACKER);
      expect(a.durum!.metin).toContain(SITE);
      for (const x of [CLIENT, String(CLIENT_PORT), SITE, ATTACKER]) expect(front[lang].cozumluSoru.soru).toContain(x);
    }
  });
});
