import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { pgpLabTexts } from '../src/i18n/pgp-deney.ts';
import { ALI, FORGED, hashFor, MESSAGE } from '../src/lib/imza.ts';
import { ALL_PARAMS, aliSig, ATTACKER_SESSION, BORA, eveSig, frame, fromSig, LESSON_STAGES, outcomeOf, pgpDef, sentMail, SESSION, simulate, unwrap, valid, wireMail, wrap, type Params } from '../src/lib/pgp.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '18-guvenli-iletisim';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'PGP ve S/MIME',
  folder: 'pgp-smime',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: pgpDef,
  texts: pgpLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Kendi iletisini Bora için', 'oturum anahtarıyla', 'İletiyi okumayı', 'doğrulama yolu'],
    en: ['own message for Bora', 'session key', 'Reading the message', 'whose key is whose'],
  },
});

const P = (koruma: Params['koruma'], saldirgan: Params['saldirgan']): Params => ({ koruma, saldirgan });

describe('PGP ve S/MIME değerleri', () => {
  it('Bora anahtarı geçerli; sarılan oturum anahtarları geri açılır', () => {
    expect(59 * 61).toBe(BORA.n);
    expect((BORA.e * BORA.d) % (58 * 60)).toBe(1);
    expect([wrap(SESSION), unwrap(wrap(SESSION)), wrap(ATTACKER_SESSION), unwrap(wrap(ATTACKER_SESSION))]).toEqual([1085, 1234, 3122, 2024]);
    expect([hashFor(MESSAGE, ALI), aliSig(), hashFor(FORGED, ALI), eveSig()]).toEqual([549, 1525, 850, 295]);
  });

  it('imza değişikliği yakalar, yalnız şifreleme sahteyi geçirir', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['okundu', 'red', 'gizli', 'sahte', 'gizli', 'red']);
    expect(ALL_PARAMS.map((p) => simulate(p).length)).toEqual([5, 5, 6, 6, 9, 9]);
    expect(fromSig(P('ikisi', 'degistirir'))).toBe(1832);
    expect(valid(P('sifreleme', 'degistirir'))).toBe(true);
    // Okuyan saldırgan hiçbir şeyi değiştirmez.
    for (const k of ['imza', 'sifreleme', 'ikisi'] as const) expect(wireMail(P(k, 'okur'))).toEqual(sentMail(P(k, 'okur')));
  });

  it('kabul edilen sahte ileti kırmızı, reddedilen ve gizli kalan yeşil', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('sifreleme', 'degistirir')).memory.rows[2]!.cells[0]).toMatchObject({ text: FORGED, mark: 'trap' });
    expect(end(P('ikisi', 'degistirir')).addr.mark).toBe('ok');
    expect(end(P('sifreleme', 'okur')).memory.rows[1]!.cells[0]!.mark).toBe('ok');
    expect(end(P('imza', 'okur')).memory.rows[1]!.cells[0]!.mark).toBe('trap');
    // İmzalama adımında imza daha şifrelenmemiştir; şifrelemeden sonra gövdenin içindedir.
    const at = (k: number) => frame({ id: 'x', show: 'calisma', p: P('ikisi', 'okur') }, (k + 0.5) / 9).memory.rows[0]!.cells[1]!.text;
    expect(at(2)).toBe(`s = ${aliSig()}`);
    expect(at(4)).toEqual({ key: 'pgp.icinde' });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('pgp-smime', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      for (const x of [hashFor(MESSAGE, ALI), aliSig(), hashFor(FORGED, ALI)]) expect(a.imza!.metin).toMatch(num(x));
      expect(a.sifre!.metin).toContain(sentMail(P('sifreleme', 'okur')).body!);
      for (const x of [SESSION, wrap(SESSION)]) expect(a.sifre!.metin).toMatch(num(x));
      for (const x of [ATTACKER_SESSION, wrap(ATTACKER_SESSION)]) expect(a.sahte!.metin).toMatch(num(x));
      expect(a.ikisi!.metin).toMatch(num(fromSig(P('ikisi', 'degistirir'))));
      for (const x of [BORA.n, SESSION, wrap(SESSION), BORA.d]) expect(front[lang].cozumluSoru.adimlar.join(' ')).toMatch(num(x));
    }
  });
});
