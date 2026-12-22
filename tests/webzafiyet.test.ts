import { describe, expect, it } from 'vitest';
import { saldiriSceneTexts } from '../src/i18n/saldiri-sahne.ts';
import { webZafiyetLabTexts } from '../src/i18n/webzafiyet-deney.ts';
import { ALL_PARAMS, COOKIE, escapeHtml, filterInput, frame, INPUT, KINDS, LESSON_STAGES, outcomeOf, readSql, run, webZafiyetDef, type Params } from '../src/lib/webzafiyet.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '20-saldirilar-savunma';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'Web zafiyetleri',
  folder: 'web-zafiyetleri',
  unit: UNIT,
  course: COURSE,
  scene: saldiriSceneTexts,
  def: webZafiyetDef,
  texts: webZafiyetLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: () => KINDS.length,
  answers: {
    tr: ['kod sayılması', 'hiç karışmadığı', 'yöneticinin', 'başka yazılışlar'],
    en: ['taken as code', 'never mixes', 'The admin', 'Other spellings'],
  },
});

const P = (saldiri: Params['saldiri'], savunma: Params['savunma']): Params => ({ saldiri, savunma });

describe('Web zafiyetleri değerleri', () => {
  it('süzgeç iki saldırıyı da kaçırır; parametre ve kaçışlama durdurur', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['girdi', 'girdi', 'giremedi', 'cerez', 'cerez', 'yazi']);
    expect(filterInput(INPUT.sql)).toBe(INPUT.sql);
    expect(filterInput(INPUT.xss)).toBe(INPUT.xss);
    // Süzgeç aradığı kalıbı gerçekten siler.
    expect(filterInput('a<script>b OR 1=1')).toBe('ab ');
  });

  it('sorgu okuyucusu tırnağı, yorumu ve veriyi ayırır', () => {
    const r = run(P('sql', 'yok'));
    expect(r.built).toBe("SELECT * FROM uye WHERE ad='ali'--' AND parola='x'");
    expect(r.pieces.map((x) => [x.role, x.text])).toEqual([
      ['program', "SELECT * FROM uye WHERE ad='"],
      ['veri', 'ali'],
      ['kod', "'--"],
      ['yorum', "' AND parola='x'"],
    ]);
    // Tırnaksız bir ad veri kalır ve parola koşulu sorguda durur.
    const q = "ad='ali' AND parola='x'";
    const safe = readSql(q, 4, 7);
    expect(safe.pieces.filter((x) => x.role === 'veri').map((x) => x.text)).toEqual(['ali']);
    expect(safe.pieces.some((x) => x.role === 'kod')).toBe(false);
    expect(safe.code).toBe(q);
    // Tırnak içindeki iki çizgi yorum başlatmaz.
    expect(readSql("ad='a--b'", 4, 8).code).toBe("ad='a--b'");
  });

  it('kaçışlama etiketi yazıya çevirir; kurulan metin parçaların toplamıdır', () => {
    expect(escapeHtml(INPUT.xss)).toBe('&lt;img src=x onerror=yolla&gt;');
    expect(run(P('xss', 'dogru')).built).not.toMatch(/<img/);
    for (const p of ALL_PARAMS.filter((x) => !(x.saldiri === 'sql' && x.savunma === 'dogru'))) expect(run(p).pieces.map((x) => x.text).join('')).toBe(run(p).built);
  });

  it('kod sayılan parça kırmızı, veri kalan yeşil', () => {
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('sql', 'yok')).memory.rows[1]!.cells.map((c) => c.mark)).toEqual([null, 'ok', 'trap', null]);
    expect(end(P('sql', 'dogru')).memory.rows[1]!.cells.map((c) => c.mark)).toEqual([null, 'ok', 'ok']);
    expect(end(P('xss', 'suzgec')).memory.rows[1]!.cells.map((c) => c.mark)).toEqual([null, 'trap', null]);
    expect(end(P('sql', 'yok')).trace.stats[0]).toEqual({ key: 'web.sayac', vars: { n: 3 } });
    expect(end(P('xss', 'dogru')).trace.stats[0]).toEqual({ key: 'web.sayac', vars: { n: 0 } });
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('web-zafiyetleri', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(INPUT.sql);
      expect(a.sql!.metin).toMatch(num(run(P('sql', 'yok')).pieces.find((x) => x.role === 'kod')!.text.length));
      expect(a.parametre!.metin).toContain(INPUT.sql);
      expect(a.xss!.metin).toContain(COOKIE);
      const steps = front[lang].cozumluSoru.adimlar.join(' ');
      const asks = 32 * Math.log2(16);
      expect(steps).toMatch(num(Math.log2(16)));
      expect(steps).toMatch(num(asks));
      expect(steps).toMatch(num(asks / 20, lang));
      expect(front[lang].cozumluSoru.cevap).toMatch(num(asks));
    }
  });
});
