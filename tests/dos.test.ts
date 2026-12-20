import { describe, expect, it } from 'vitest';
import { agGuvenligiSceneTexts } from '../src/i18n/ag-guvenligi-sahne.ts';
import { dosLabTexts } from '../src/i18n/dos-deney.ts';
import { ALL_PARAMS, ATTACKER, BACKLOG, dosDef, FLOOD, frame, LESSON_STAGES, outcomeOf, PER_IP, simulate, USER, type Params } from '../src/lib/dos.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '19-ag-guvenligi';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Hizmet engelleme',
  folder: 'hizmet-engelleme',
  unit: UNIT,
  course: COURSE,
  scene: agGuvenligiSceneTexts,
  def: dosDef,
  texts: dosLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['Yarı açık', 'sınırın altında', 'sıra numarasında', 'çok sayıda kaynaktan'],
    en: ['half-open', 'under the limit', 'sequence number', 'many sources'],
  },
});

const P = (savunma: Params['savunma'], kaynak: Params['kaynak']): Params => ({ savunma, kaynak });
const fates = (p: Params) => simulate(p).filter((x) => x.kind === 'sel').flatMap((x) => x.syns.map((y) => y.fate));

describe('Hizmet engelleme değerleri', () => {
  it('kuyruk dolunca kullanıcı düşer; sınır yalnız tek kaynakta, çerez iki kaynakta da işe yarar', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['dustu', 'dustu', 'baglandi', 'dustu', 'baglandi', 'baglandi']);
    expect(fates(P('yok', 'tek')).filter((f) => f === 'kuyruk')).toHaveLength(BACKLOG);
    expect(fates(P('sinir', 'tek')).filter((f) => f === 'sinir')).toHaveLength(FLOOD - PER_IP);
    expect(fates(P('sinir', 'dagitik')).filter((f) => f === 'sinir')).toHaveLength(0);
    expect(fates(P('cerez', 'dagitik')).filter((f) => f === 'cerez')).toHaveLength(FLOOD - BACKLOG);
    // Kuyruk hiçbir zaman sınırını aşmaz.
    for (const p of ALL_PARAMS) for (const x of simulate(p)) expect(x.queue.length).toBeLessThanOrEqual(BACKLOG);
    // Sınırlı kuyrukta saldırgan en çok PER_IP yer tutar; kullanıcı ACK ile kuyruktan çıkar.
    expect(simulate(P('sinir', 'tek')).at(-1)!.queue).toEqual([ATTACKER, ATTACKER, ATTACKER]);
    expect(simulate(P('sinir', 'tek'))[3]!.queue).toContain(USER);
  });

  it('kullanıcının düşmesi kırmızı, bağlanması yeşil; kuyruk hücreleri adresin sonunu taşır', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('yok', 'tek')).memory.rows[2]!.cells[0]!.mark).toBe('trap');
    expect(end(P('cerez', 'tek')).memory.rows[2]!.cells[0]!.mark).toBe('ok');
    expect(end(P('yok', 'dagitik')).memory.rows[0]!.cells.map((c) => c.text)).toEqual(['.101', '.102', '.103', '.104', '.105', '.106', '.107', '.108']);
    expect(end(P('sinir', 'tek')).trace.items.map((x) => x.mark)).toEqual(['miss', 'ok', 'ok', 'ok', 'ok']);
    // Savunma yokken sel satırında yalnız düşenler sayılır.
    expect(end(P('yok', 'tek')).memory.rows[1]!.cells.map((c) => c.text)).toEqual([{ key: 'dos.dolu', vars: { n: 4 } }]);
    expect(end(P('sinir', 'tek')).memory.rows[1]!.cells.map((c) => c.text)).toEqual([{ key: 'dos.dolu', vars: { n: 0 } }, { key: 'dos.sinirSay', vars: { n: FLOOD - PER_IP } }]);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('hizmet-engelleme', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(String(BACKLOG));
      expect(a.kurulum!.metin).toContain(String(FLOOD));
      expect(a.sinir!.metin).toContain(String(FLOOD - PER_IP));
      expect(a.cerez!.metin).toContain(String(FLOOD - BACKLOG));
      // 1024 yer, 60 saniye: saniyede 17,07 yani 18 SYN, 18 × 60 = 1080 bayt.
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const rate = Math.ceil(1024 / 60);
      expect(steps).toMatch(num(Number((1024 / 60).toFixed(2)), lang));
      expect(steps).toMatch(num(rate));
      expect(steps).toMatch(num(rate * 60));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(rate * 60));
    }
  });
});
