import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { pasifLabTexts } from '../src/i18n/pasif-deney.ts';
import { PASIF_PARTS } from '../src/components/sahneler/PasifSahnesi.tsx';
import {
  ACTIVE,
  ALARM_AT,
  ALL_PARAMS,
  arrow,
  experiment,
  frameAt,
  ITEMS,
  LESSON_STAGES,
  lesson,
  LOG_SHOWN,
  outcome,
  PASIF_NARROW,
  PASIF_WIDE,
  rowY,
  SOURCES,
  TARGET_IP,
  TESTER_IP,
  textWidth,
  visible,
  YIELD,
  type Box,
  type PasifLayout,
  type Params,
  type Stage,
} from '../src/lib/pasif.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'sorgu', p });
const DOC_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/;

describe('Pasif keşif benzetimi', () => {
  it('elle: kaynakların verdiği bilgi ve bıraktığı iz', () => {
    expect(outcome({ source: 'ct', guard: 'yok' })).toEqual({ active: false, items: ['portal', 'vpn', 'test'], hidden: [], logs: 0, alarm: false });
    expect(outcome({ source: 'ct', guard: 'var' })).toMatchObject({ items: [], hidden: ['portal', 'vpn', 'test'] });
    expect(outcome({ source: 'rdap', guard: 'var' })).toMatchObject({ items: ['ns', 'blok'], hidden: ['kisi'] });
    expect(outcome({ source: 'arsiv', guard: 'var' })).toMatchObject({ items: ['panel'], hidden: [] });
    expect(outcome({ source: 'ziyaret', guard: 'yok' })).toMatchObject({ active: true, logs: 3, alarm: false });
    expect(outcome({ source: 'tarama', guard: 'var' })).toMatchObject({ active: true, items: ['portlar'], logs: 1000, alarm: true });
    // Çözümlü soru: önlemli şirkette RDAP ve arşiv birlikte 3 bilgi verir, iz bırakmaz.
    const both = [outcome({ source: 'rdap', guard: 'var' }), outcome({ source: 'arsiv', guard: 'var' })];
    expect(both.reduce((n, o) => n + o.items.length, 0)).toBe(3);
    expect(both.every((o) => o.logs === 0)).toBe(true);
  });

  it('kural: pasif kaynak hiç iz bırakmaz; aktif keşif hep bırakır; önlem bilgiyi yalnız azaltır, aktif keşfi etkilemez', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect(o.active).toBe(ACTIVE.includes(p.source));
      expect(o.logs > 0).toBe(o.active);
      if (o.alarm) expect(o.active).toBe(true);
      expect([...o.items, ...o.hidden].sort()).toEqual([...YIELD[p.source].yok].sort());
      if (p.guard === 'yok' || o.active) expect(o.hidden).toEqual([]);
    }
    // Her bilgi tek bir kaynaktan gelir.
    const all = SOURCES.flatMap((s) => YIELD[s].yok);
    expect([...all].sort()).toEqual([...ITEMS].sort());
    for (const ip of [TESTER_IP, TARGET_IP]) expect(ip).toMatch(DOC_IP);
  });

  it('paket gider ve döner; bilgi cevaptan sonra; kayıt yalnız aktifte ve istek varınca; uyarı en sonda', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      let lastItems = 0;
      let lastCount = 0;
      let lastPacket = -1;
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        if (v.packet !== null) {
          expect(v.packet).toBeGreaterThanOrEqual(lastPacket);
          lastPacket = v.packet;
          expect(v.items).toBe(0);
        }
        expect(v.items).toBeGreaterThanOrEqual(lastItems);
        expect(v.count).toBeGreaterThanOrEqual(lastCount);
        lastItems = v.items;
        lastCount = v.count;
        if (!o.active) expect([v.logs, v.count]).toEqual([0, 0]);
        if (v.logs > 0) expect(v.packet === null || v.packet >= 1).toBe(true);
        expect(v.logs).toBeLessThanOrEqual(LOG_SHOWN);
        expect(v.alarm).toBe(o.alarm && q >= ALARM_AT);
      }
      const end = visible(full(p), 1);
      expect([end.items, end.count, end.done]).toEqual([o.items.length, o.logs, true]);
      expect(end.logs).toBe(Math.min(o.logs, LOG_SHOWN));
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.packet, bos.items, bos.logs, bos.alarm]).toEqual([null, 0, 0, false]);
  });

  it('ders adımları: iki pasif kaynak, port tarama ve önlemli şirket', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'ct', 'arama', 'tarama', 'onlem']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).active)).toEqual([false, false, true, false]);
    expect(outcome(LESSON_STAGES[4]!.p).items).toEqual([]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ source: 'ziyaret', guard: 'var' }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          expect(fr.q).toBeGreaterThanOrEqual(last);
          last = fr.q;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('Pasif keşif dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/21-sizma-testi-kesif/pasif-kesif/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; adresler belgeleme bloklarından', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of PASIF_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      for (const ip of text.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? []) expect(ip).toMatch(DOC_IP);
    }
  });

  it('adım metinleri benzetimin izini söyler', () => {
    const t = front(tr).adimlar;
    const e = front(en).adimlar;
    expect(t.tarama!.metin).toContain(`${outcome({ source: 'tarama', guard: 'yok' }).logs} bağlantı denemesi`);
    expect(e.tarama!.metin).toContain(`${outcome({ source: 'tarama', guard: 'yok' }).logs} connection attempts`);
    for (const id of ['ct', 'arama']) {
      expect(t[id]!.metin).toMatch(/kayd\S* hiçbir satır düşmez|kaydı yine boş/);
      expect(e[id]!.metin).toMatch(/no line lands|still empty/);
    }
  });

  it('sorularda doğru cevap: üçüncü taraf, herkese açık kayıt, joker, arşiv', () => {
    for (const [text, answers] of [
      [tr, ['üçüncü taraflara', 'herkese açık', 'Alt alan', 'Web arşivi']],
      [en, ['third parties', 'public log', 'subdomains', 'web archive']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Pasif keşif deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar ve aynı kayıt satırları', () => {
    const { tr: a, en: b } = pasifLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['kinds', 'sources', 'hosts', 'logLines', 'items', 'hiddenNotes', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(b.scene.logLines).toEqual(a.scene.logLines);
    expect(keysOf(a.scene.items)).toEqual([...ITEMS].sort());
    // Önlemin gizlediği her kaynak için bir not var.
    const guarded = SOURCES.filter((s) => outcome({ source: s, guard: 'var' }).hidden.length > 0);
    expect(keysOf(a.scene.hiddenNotes)).toEqual([...guarded].sort());
    for (const lang of LANGS) for (const lines of Object.values(pasifLabTexts[lang].scene.logLines)) expect(lines).toHaveLength(LOG_SHOWN);
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const p of ALL_PARAMS) {
      const lab = experiment(p);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = pasifLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(pasifLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin izini ve önlemin etkisini söyler', () => {
    const s = pasifLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      expect(r.includes('hiçbir satır düşmez')).toBe(!o.active);
      expect(r.includes('saldırı tespit')).toBe(o.alarm);
      if (o.active) expect(r).toContain(`${o.logs} `);
      expect(r.includes('gizledi')).toBe(o.hidden.length > 0);
      for (const x of o.items) expect(r).toContain(s.names[`i-${x}`]);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = pasifLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Pasif keşif sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor; oklar kutuların arasından geçer', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [PASIF_WIDE, PASIF_NARROW] as PasifLayout[])
      for (const lang of LANGS) {
        const s = pasifLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['tester', v.tester],
          ['source', v.source],
          ['target', v.target],
          ['notebook', v.notebook],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        for (const a of [arrow(v, false), arrow(v, true)]) if (a.x2 - a.x1 < 24) problems.push(`${tag} ok çok kısa`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        for (const t of [s.tester, ...Object.values(s.kinds)]) if (textWidth(t, fs) > inner(v.tester)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.tester, 2) + 4 > v.tester[3]) problems.push(`${tag} test eden taşar`);
        for (const t of [s.third, s.noThird]) if (textWidth(t, fs) > inner(v.source)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of Object.values(s.sources)) if (textWidth(t, fs - 1) > inner(v.source)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of Object.values(s.hosts)) if (textWidth(t, fs - 2) > inner(v.source)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.source, 2) + 4 > v.source[3]) problems.push(`${tag} kaynak taşar`);
        if (textWidth(s.target, fs) + textWidth(TARGET_IP, fs - 2) + 10 > inner(v.target)) problems.push(`${tag} hedef başlığı adresle çakışır`);
        if (textWidth(s.log, fs - 1) + textWidth(s.count.replace('{n}', '1000'), fs - 1) + 10 > inner(v.target)) problems.push(`${tag} kayıt sayısı çakışır`);
        for (const t of [s.alarm, s.noLog]) if (textWidth(t, fs - 1) > inner(v.target)) problems.push(`${tag} ${t} sığmaz`);
        for (const lines of Object.values(s.logLines)) for (const l of lines) if (textWidth(`${TESTER_IP} ${l}`, fs - 2) > inner(v.target)) problems.push(`${tag} ${l} sığmaz`);
        if (rowY(v, v.target, 1 + LOG_SHOWN) + 4 > v.target[3]) problems.push(`${tag} kayıt taşar`);
        for (const t of [s.notebook]) if (textWidth(t, fs) > inner(v.notebook)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of [...Object.values(s.items), s.empty, s.waiting]) if (textWidth(t, fs - 1) > inner(v.notebook)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of Object.values(s.hiddenNotes)) if (textWidth(t, fs - 2) > inner(v.notebook)) problems.push(`${tag} ${t} sığmaz`);
        // En kalabalık defter: üç bilgi ve bir not.
        const most = Math.max(...SOURCES.flatMap((x) => [outcome({ source: x, guard: 'yok' }), outcome({ source: x, guard: 'var' })].map((o) => Math.max(1, o.items.length) + (o.hidden.length ? 1 : 0))));
        if (rowY(v, v.notebook, most) + 4 > v.notebook[3]) problems.push(`${tag} defter taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(PASIF_NARROW.height).toBeLessThanOrEqual(290);
  });
});
