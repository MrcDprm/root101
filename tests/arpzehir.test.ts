import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { arpZehirLabTexts } from '../src/i18n/arpzehir-deney.ts';
import { ALL_PARAMS, arpZehirDef, ATTACKER, frame, GATEWAY, LESSON_STAGES, MAC, outcomeOf, PASSWORD, poisoned, simulate, SITE, VICTIM, type Params } from '../src/lib/arpzehir.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'ARP zehirleme',
  folder: 'arp-zehirleme',
  unit: UNIT,
  course: COURSE,
  scene: agGuvenligiSceneTexts,
  def: arpZehirDef,
  texts: arpZehirLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['doğrulanmadan kabul', 'iletmeye devam', 'DHCP', 'şifreli baytları'],
    en: ['without checking', 'keeps forwarding', 'DHCP', 'encrypted bytes'],
  },
});

const P = (koruma: Params['koruma'], trafik: Params['trafik']): Params => ({ koruma, trafik });

describe('ARP zehirleme değerleri', () => {
  it('korumasız anahtarda iki önbellek de saldırgana döner; DAI iki sahte cevabı da düşürür', () => {
    const last = (p: Params) => simulate(p).at(-1)!;
    expect(last(P('yok', 'http'))).toMatchObject({ victimCache: MAC.saldirgan, gatewayCache: MAC.saldirgan });
    expect(last(P('dai', 'http'))).toMatchObject({ victimCache: MAC.gw, gatewayCache: MAC.kurban });
    expect(simulate(P('dai', 'https')).filter((x) => x.dropped).map((x) => x.kind)).toEqual(['sahte1', 'sahte2']);
    expect(ALL_PARAMS.map(poisoned)).toEqual([true, true, false, false]);
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['okudu', 'arada', 'engel', 'engel']);
  });

  it('okunan parola kırmızı, şifreli veri sarı, düşen sahte cevap yeşil', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('yok', 'http')).memory.rows[1]!.cells[1]!).toMatchObject({ text: { key: 'arpz.parola', vars: { w: PASSWORD } }, mark: 'trap' });
    expect(end(P('yok', 'https')).memory.rows[1]!.cells[1]!.mark).toBe('miss');
    expect(end(P('dai', 'http')).trace.items.map((x) => x.mark)).toEqual([null, 'ok', 'ok', 'ok', null]);
    expect(end(P('dai', 'http')).memory.rows[0]!.cells.map((c) => c.mark)).toEqual(['ok', 'ok', null]);
    expect(end(P('yok', 'http')).trace.stats[0]).toEqual({ key: 'arpz.sayac', vars: { n: 2 } });
    // Son adımda zehirli önbellek satırı kırmızı kalır, korumalı ağda işaret yoktur.
    expect(end(P('yok', 'https')).mmu).toMatchObject({ hit: 0, mark: 'trap' });
    expect(end(P('dai', 'http')).mmu.hit).toBeNull();
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('arp-zehirleme', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const s of [VICTIM, GATEWAY, ATTACKER, SITE]) expect(a.kurulum!.metin).toContain(s);
      expect(a.zehir!.metin).toContain(MAC.saldirgan);
      expect(a.zehir!.metin).toContain(PASSWORD);
      // 30 dakikada her 2 saniyede iki cevap: 1800 / 2 = 900 tur, 900 × 2 = 1800 cevap.
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const rounds = (30 * 60) / 2;
      expect(steps).toMatch(num(rounds));
      expect(steps).toMatch(num(rounds * 2));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(rounds * 2));
    }
  });
});
