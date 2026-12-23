import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { pkiLabTexts } from '../src/i18n/pki-deney.ts';
import { ALL_PARAMS, chainOf, checkOf, FAKE_KEY, frame, hashOf, LESSON_STAGES, MID_KEY, outcomeOf, pkiDef, ROOT_KEY, sigOf, simulate, type Params } from '../src/lib/pki.ts';
import { modPow } from '../src/lib/rsa.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '18-guvenli-iletisim';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Sertifikalar ve PKI',
  folder: 'pki',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: pkiDef,
  texts: pkiLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['depodaki bir köke', 'İmzaya geçmeden', 'Saldırganın sertifikaları', 'çevrimdışı'],
    en: ['reaches a root', 'stopped before', 'attacker certificates are accepted', 'kept offline'],
  },
});

const P = (sertifika: Params['sertifika'], depo: Params['depo']): Params => ({ sertifika, depo });

describe('Sertifikalar ve PKI değerleri', () => {
  it('üç anahtar da geçerli RSA anahtarı; imzalar elle açılınca özet çıkar', () => {
    for (const [k, p, q] of [[ROOT_KEY, 53, 61], [MID_KEY, 47, 59], [FAKE_KEY, 59, 61]] as const) {
      expect(p * q).toBe(k.n);
      expect((k.e * k.d) % ((p - 1) * (q - 1))).toBe(1);
    }
    const [site, mid] = chainOf(P('gercek', 'temiz'));
    expect([hashOf(site!), sigOf(site!), hashOf(mid!), sigOf(mid!)]).toEqual([754, 1836, 3002, 2609]);
    expect(modPow(2609, 17, 3233)).toBe(3002);
    expect([hashOf(chainOf(P('sahte', 'temiz'))[0]!), sigOf(chainOf(P('sahte', 'temiz'))[0]!)]).toEqual([2000, 2942]);
    for (const p of ALL_PARAMS) for (const c of chainOf(p)) expect(checkOf(c)).toBe(hashOf(c));
  });

  it('ilk tutmayan denetimde durur; sahte sertifika yalnız kök eklenince geçer', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['kabul', 'kabul', 'red-tarih', 'red-tarih', 'red-ad', 'red-ad', 'red-kok', 'sahte']);
    expect(ALL_PARAMS.map((p) => simulate(p).length)).toEqual([5, 5, 2, 2, 1, 1, 4, 4]);
    // Saldırgan kendi imzalı kökünü de gönderir; tarayıcı yalnız yaprağın imzasını denetler, kökün depoda olmasına bakar.
    const fake = chainOf(P('sahte', 'temiz'));
    expect(fake.map((c) => [c.ad, c.veren])).toEqual([['banka.com', 'Sahte Kök'], ['Sahte Kök', 'Sahte Kök']]);
    expect(simulate(P('sahte', 'temiz')).map((x) => `${x.kind}${x.i}`)).toEqual(['ad0', 'tarih0', 'imza0', 'kok1']);
  });

  it('sonda tutmayan ya da sahteyi geçiren denetim kırmızı, gerçek zincir yeşil', () => {
    const end = (p: Params) => {
      const f = frame({ id: 'x', show: 'calisma', p }, 1);
      return [f.addr.mark, f.trace.items.at(-1)!.mark];
    };
    expect(end(P('gercek', 'temiz'))).toEqual(['ok', 'ok']);
    expect(end(P('suresi', 'temiz'))).toEqual(['trap', 'trap']);
    expect(end(P('sahte', 'temiz'))).toEqual(['trap', 'trap']);
    expect(end(P('sahte', 'ekli'))).toEqual(['trap', 'trap']);
    // Depo satırında saldırganın kökü yalnız eklendiyse görünür.
    const store = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[2]!.cells.map((c) => c.text);
    expect(store(P('sahte', 'temiz'))).toEqual(['@pki.kim.kok', '', '']);
    expect(store(P('sahte', 'ekli'))).toEqual(['@pki.kim.kok', '@pki.kim.sahte', '']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('pki', UNIT, COURSE);
    const [site, mid] = chainOf(P('gercek', 'temiz'));
    const fake = chainOf(P('sahte', 'temiz'))[0]!;
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of [sigOf(site!), hashOf(site!), sigOf(mid!), hashOf(mid!)]) expect(a.zincir!.metin).toMatch(num(x));
      expect(a.sure!.metin).toContain(chainOf(P('suresi', 'temiz'))[0]!.bitis);
      for (const x of [sigOf(fake), hashOf(fake)]) expect(a.sahte!.metin).toMatch(num(x));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(checkOf(mid!)));
    }
  });
});
