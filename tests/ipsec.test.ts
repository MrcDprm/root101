import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { ipsecLabTexts } from '../src/i18n/ipsec-deney.ts';
import { ALL_PARAMS, cipherOf, DATA, finalPacket, frame, GATEWAYS, HOSTS, icvIn, icvOf, ipsecDef, leaks, LESSON_STAGES, natBreaks, outcomeOf, simulate, type Params } from '../src/lib/ipsec.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '18-guvenli-iletisim';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'VPN ve IPsec',
  folder: 'vpn-ipsec',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: ipsecDef,
  texts: ipsecLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['AH şifrelemez', 'iç adresler ve içerik', 'ICV adresi kapsar', 'İki ucun adresini'],
    en: ['AH does not encrypt', 'inner addresses and content', 'ICV covers the address', 'two end addresses'],
  },
});

const P = (protokol: Params['protokol'], kip: Params['kip']): Params => ({ protokol, kip });

describe('VPN ve IPsec değerleri', () => {
  it('gözlemcinin okuduğu iç bilgi ve NAT', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['hepsi', 'hepsi', 'uclar', 'gecitler']);
    expect(ALL_PARAMS.map((p) => leaks(p).length)).toEqual([3, 3, 1, 0]);
    expect(ALL_PARAMS.map(natBreaks)).toEqual([true, true, false, false]);
    // ESP tünelinde açık kalan yalnız dış başlık, SPI ve ICV.
    expect(finalPacket(P('esp', 'tunel')).filter((s) => !s.enc).map((s) => s.part)).toEqual(['disIp', 'ipsec', 'icv']);
    expect(finalPacket(P('esp', 'tunel'))[0]!.plain).toBe(GATEWAYS[0]);
  });

  it('ICV kapsamı: AH her şeyi, ESP dış başlık dışını; kapsanan alan değişince ICV değişir', () => {
    for (const p of ALL_PARAMS) {
      const f = finalPacket(p);
      expect(icvIn(f)).toBe(icvOf(f));
      const changed = f.map((s, i) => (i === 0 ? { ...s, plain: '192.168.1.9' } : s));
      expect(icvOf(changed) !== icvOf(f)).toBe(natBreaks(p));
    }
  });

  it('gözlemde açık veri kırmızı, şifreli yeşil, açık uç adresi sarı', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    // AH'nin ICV'si başlığının hemen ardında, ESP'ninki paketin sonunda.
    expect(finalPacket(P('ah', 'tasima')).map((s) => s.part)).toEqual(['ip', 'ipsec', 'icv', 'tcp', 'veri']);
    expect(finalPacket(P('esp', 'tasima')).map((s) => s.part)).toEqual(['ip', 'ipsec', 'tcp', 'veri', 'icv']);
    expect(end(P('ah', 'tasima')).memory.rows[1]!.cells.map((c) => c.mark)).toEqual(['miss', null, null, 'trap', 'trap']);
    // Hedef adresi açıksa görünür, tünelde iç hedef şifrelidir.
    expect(end(P('ah', 'tasima')).memory.rows[2]!.cells[0]!.text).toBe(HOSTS.tasima[1]);
    expect(end(P('esp', 'tunel')).memory.rows[2]!.cells.map((c) => c.text)).toEqual([GATEWAYS[1], '', cipherOf(HOSTS.tunel[1]), '', '', '']);
    expect(end(P('esp', 'tunel')).memory.rows[1]!.cells.map((c) => c.mark)).toEqual([null, null, 'ok', 'ok', 'ok', null]);
    expect(end(P('esp', 'tasima')).memory.rows[1]!.cells[3]!.text).toBe(cipherOf(DATA));
  });

  it('adım metinleri benzetimle uyumlu', () => {
    const { front } = readLesson('vpn-ipsec', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of HOSTS.tasima) expect(a.kurulum!.metin).toContain(x);
      expect(a.ah!.metin).toContain(DATA);
      expect(a.esp!.metin).toContain(cipherOf(DATA));
      for (const x of GATEWAYS) expect(a.tunel!.metin).toContain(x);
      for (const x of [...GATEWAYS, ...HOSTS.tunel]) expect(front[lang].cozumluSoru.soru).toContain(x);
    }
  });
});
