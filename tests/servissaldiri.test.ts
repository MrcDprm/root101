import { describe, expect, it } from 'vitest';
import { servisSaldiriLabTexts } from '../src/i18n/servissaldiri-deney.ts';
import { somuruSceneTexts } from '../src/i18n/somuru-sahne.ts';
import { ALL_PARAMS, frame, INFO, LESSON_STAGES, outcomeOf, servisSaldiriDef, simulate, type Params } from '../src/lib/servissaldiri.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '23-somuru';
const COURSE = 'sizma';
memTopicTests({
  name: 'Ağ servislerine saldırılar',
  folder: 'ag-servisleri',
  unit: UNIT,
  course: COURSE,
  scene: somuruSceneTexts,
  def: servisSaldiriDef,
  texts: servisSaldiriLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['herkese açık bırakılması', 'ağda şifresiz', 'görülememesi', 'Bir örneği'],
    en: ['open to all', 'without encryption', 'cannot be seen', 'one example'],
  },
});

const P = (servis: Params['servis'], ayar: Params['ayar']): Params => ({ servis, ayar });

describe('Ağ servisleri değerleri', () => {
  it('sonucu servis değil ayar belirler; adım sayısı ulaşılan yere kadardır', () => {
    for (const s of ['ftp', 'snmp', 'redis'] as const) expect((['acik', 'parola', 'kisitli'] as const).map((a) => outcomeOf(P(s, a)))).toEqual(['okundu', 'girilemedi', 'gorunmedi']);
    expect(simulate(P('ftp', 'acik'))).toEqual(['tara', 'dene', 'oku', 'rapor']);
    expect(simulate(P('ftp', 'parola'))).toEqual(['tara', 'dene', 'rapor']);
    expect(simulate(P('ftp', 'kisitli'))).toEqual(['tara', 'rapor']);
    expect([INFO.ftp.port, INFO.snmp.port, INFO.redis.port]).toEqual([21, 161, 6379]);
  });

  it('parolasız cevap kırmızı, reddedilen giriş yeşil; görünmeyen servise istek yollanmaz', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    const rows = (p: Params) => end(p).memory.rows.map((r) => [r.cells[0]!.text, r.cells[0]!.mark]);
    expect(rows(P('redis', 'acik'))).toEqual([['PING', null], ['PONG', 'trap'], [{ key: 'servis.bilgi.redis' }, 'trap']]);
    expect(rows(P('redis', 'parola'))).toEqual([['PING', null], [INFO.redis.red, 'ok'], [{ key: 'servis.bilgi.girilemedi' }, 'miss']]);
    expect(rows(P('redis', 'kisitli'))).toEqual([[{ key: 'servis.denenmedi' }, null], [{ key: 'servis.sessiz' }, 'ok'], [{ key: 'servis.bilgi.gorunmedi' }, 'ok']]);
    expect(rows(P('snmp', 'parola'))[1]).toEqual([{ key: 'servis.cevapyok' }, 'ok']);
    // Alt satır ayarı doğru söyler; parola konmuş servise parolasız denmez.
    expect((['acik', 'parola', 'kisitli'] as const).map((a) => end(P('redis', a)).trace.stats)).toEqual([[{ key: 'servis.sayac.redis' }], [{ key: 'servis.sayac.girilemedi' }], [{ key: 'servis.sayac.gorunmedi' }]]);
  });

  it('ayar anlaşılmadan ne not ne sayaç onu söyler; FTP parolası ayrı bir bulgudur', () => {
    for (const p of ALL_PARAMS) {
      const n = simulate(p).length;
      for (let k = 1; k <= n; k++) {
        const f = frame({ id: 'x', show: 'calisma', p }, k / n);
        const waiting = JSON.stringify(f.trace.stats).includes('servis.sayac.bekler');
        expect(f.mmu.note, `${p.servis}-${p.ayar} ${k}`).toEqual(waiting ? null : { key: `servis.not.${p.ayar}` });
        expect(waiting).toBe(p.ayar !== 'kisitli' && k === 1);
      }
    }
    const found = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1).memory.rows[2]!.cells[0]!.text;
    expect(found(P('ftp', 'parola'))).toEqual({ key: 'servis.bilgi.ftpparola' });
    expect(found(P('redis', 'parola'))).toEqual({ key: 'servis.bilgi.girilemedi' });
    expect(INFO.snmp.host).not.toBe(INFO.ftp.host);
  });

  it('tabloda giriş durumu denemeden önce belli olmaz ve yalnız denenen serviste yazar', () => {
    const at = (p: Params, k: number) => frame({ id: 'x', show: 'calisma', p }, k / simulate(p).length).mmu.rows.map((r) => r[2]);
    expect(at(P('snmp', 'acik'), 1)).toEqual(['-', { key: 'servis.giris.bilinmez' }, '-']);
    expect(at(P('snmp', 'acik'), 2)).toEqual(['-', { key: 'servis.giris.serbest' }, '-']);
    expect(at(P('snmp', 'kisitli'), 1)).toEqual(['-', { key: 'servis.giris.gorunmez' }, '-']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('ag-servisleri', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(INFO.ftp.host);
      expect(a.kurulum!.metin).toMatch(num(INFO.ftp.port));
      expect(a.snmp!.metin).toMatch(num(INFO.snmp.port));
      expect(a.redis!.metin).toMatch(num(INFO.redis.port));
      // Sahnedeki sayılar adım metinlerindekilerle aynı.
      const scene = somuruSceneTexts[lang].servis.bilgi;
      for (const [text, step] of [[scene.snmp, a.snmp!.metin], [scene.redis, a.redis!.metin]] as const) expect(step).toMatch(num(Number(/\d+/.exec(text)![0])));
      // Hesabın girdileri soruda da aynı sayılarla geçmeli.
      for (const n of [256, 3, 8]) expect(front[lang].cozumluSoru.soru).toMatch(num(n));
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const tries = 256 * 3;
      const seconds = tries / 2;
      expect(steps).toMatch(num(tries));
      expect(steps).toMatch(num(seconds));
      for (const text of [steps, front[lang].cozumluSoru.cevap]) {
        expect(text).toMatch(num(seconds / 60, lang));
        expect(text).toMatch(num(seconds / 8));
      }
    }
  });
});
