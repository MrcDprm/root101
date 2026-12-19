import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { httpsLabTexts } from '../src/i18n/https-deney.ts';
import { ALL_PARAMS, frame, httpsDef, LESSON_STAGES, outcomeOf, PASSWORD, seenOf, simulate, SITE, type Params } from '../src/lib/https.ts';
import { memTopicTests, readLesson } from './bellek-ortak.ts';

const UNIT = '18-guvenli-iletisim';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'HTTPS',
  folder: 'https',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: httpsDef,
  texts: httpsLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['açık giden ilk', 'Ağa çıkmadan', 'Alan adını', 'ön yükleme'],
    en: ['first plain request', 'before it leaves', 'domain name', 'preload list'],
  },
});

const P = (hsts: Params['hsts'], saldirgan: Params['saldirgan']): Params => ({ hsts, saldirgan });

describe('HTTPS değerleri', () => {
  it('saldırganın eline geçen: ilk istek, parola ya da yalnız alan adı', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['istek', 'parola', 'alan', 'alan']);
    expect(seenOf(P('yok', 'siyirir')).some((x) => x.ne === 'parola' && x.deger === PASSWORD)).toBe(true);
    // HSTS varken açık http ile giden hiçbir şey yok.
    for (const p of [P('var', 'dinler'), P('var', 'siyirir')]) {
      expect(simulate(p).some((x) => x.user === 'http' || x.bank === 'http')).toBe(false);
      expect(seenOf(p).every((x) => x.kaynak === 'SNI' && x.deger === SITE)).toBe(true);
    }
    // TLS kurulan her bağlantıda dinleyen SNI'deki alan adını görür.
    expect(seenOf(P('yok', 'dinler')).some((x) => x.kaynak === 'SNI')).toBe(true);
    // 301 cevabı https adresini taşır ama kendisi açık http ile, 80'den gelir.
    const redirect = frame({ id: 'x', show: 'calisma', p: P('yok', 'dinler') }, 2.5 / 5).addr;
    expect(redirect.fields.map((f) => f.value)).toEqual(['http', '80']);
    // Sıyırmada iki hat farklı şema kullanır.
    expect(simulate(P('yok', 'siyirir')).filter((x) => x.user === 'http' && x.bank === 'https').length).toBe(3);
  });

  it('parolayı açık taşıyan form kırmızı, https yeşil', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('yok', 'siyirir')).addr.mark).toBe('trap');
    expect(end(P('yok', 'siyirir')).mmu.mark).toBe('trap');
    // Son adımda parolayı taşıyan tarayıcı hattı da kırmızı; mavi olmaz.
    expect(end(P('yok', 'siyirir')).memory.rows[0]!.cells[3]!.mark).toBe('trap');
    expect(end(P('yok', 'dinler')).addr.mark).toBe('ok');
    expect(end(P('var', 'siyirir')).trace.items.map((x) => x.mark)).toEqual([null, null, 'ok', 'ok']);
  });

  it('adım metinleri benzetimle uyumlu', () => {
    const { front } = readLesson('https', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.yonlendirme!.metin).toContain('GET /');
      expect(a.siyirma!.metin).toContain(PASSWORD);
      expect(a.hsts!.metin).toContain(SITE);
      expect(front[lang].cozumluSoru.adimlar.join(' ')).toMatch(/365/);
    }
    expect(31536000 / 86400).toBe(365);
  });
});
