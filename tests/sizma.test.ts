import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { sizmaLabTexts } from '../src/i18n/sizma-deney.ts';
import { SIZMA_PARTS } from '../src/components/sahneler/SizmaSahnesi.tsx';
import {
  ALL_PARAMS,
  ASSET_OF,
  ASSETS,
  assetBox,
  BUDGET,
  COST,
  experiment,
  FALSE_ALARM,
  FINDINGS,
  frameAt,
  hourX,
  LESSON_STAGES,
  lesson,
  outcome,
  RECON,
  rowY,
  shortfall,
  SIZMA_NARROW,
  SIZMA_WIDE,
  textWidth,
  visible,
  type Box,
  type Params,
  type SizmaLayout,
  type Stage,
} from '../src/lib/sizma.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'test', p });

describe('Sızma testi benzetimi', () => {
  it('elle hesaplanan saatler ve sonuçlar', () => {
    const o = (kind: Params['kind'], box: Params['box']) => outcome({ kind, box });
    // Kara: 16 + 4 + 6 + 1 = 27; portal hesap ister.
    expect(o('sizma', 'kara')).toMatchObject({ hours: 27, proven: 2, possible: 0, falseInReport: 0, notFound: 2 });
    expect(o('sizma', 'kara').missing).toEqual({ idor: 'hesap', sql: 'hesap' });
    // Gri: 6 + 4 + 6 + 1 + 8 = 25; SQL injection 10 saat ister, 7 kalır.
    expect(o('sizma', 'gri')).toMatchObject({ hours: 25, proven: 3, notFound: 1 });
    expect(shortfall({ kind: 'sizma', box: 'gri' })).toEqual({ finding: 'sql', need: 10, left: 7 });
    // Beyaz: 2 + 4 + 6 + 1 + 8 + 3 = 24.
    expect(o('sizma', 'beyaz')).toMatchObject({ hours: 24, proven: 4, notFound: 0 });
    expect(o('tarama', 'kara')).toMatchObject({ hours: 2, proven: 0, possible: 2, falseInReport: 1, notFound: 2 });
    expect(o('tarama', 'gri')).toMatchObject({ hours: 3, proven: 0, possible: 3, falseInReport: 1, notFound: 1 });
    expect(o('tarama', 'beyaz')).toEqual(o('tarama', 'gri'));
  });

  it('kural: tarama hiçbir şeyi kanıtlamaz ve IDOR\'u bulamaz; sızma testi yanlış alarmı raporda bırakmaz ve süreyi aşmaz', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect(o.proven + o.possible + o.notFound).toBe(FINDINGS.length - 1);
      if (p.kind === 'tarama') {
        expect(o.proven).toBe(0);
        expect(o.status.idor).toBe('bulunamadi');
        expect(o.status[FALSE_ALARM]).toBe('yanlis');
      } else {
        expect(o.possible + o.falseInReport).toBe(0);
        expect(o.status[FALSE_ALARM]).toBe('elendi');
        expect(o.hours).toBeLessThanOrEqual(BUDGET);
        // Bloklar sırayla, boşluksuz ve üst üste binmeden dizilir; ilk blok keşiftir.
        expect(o.blocks[0]).toEqual({ id: 'kesif', start: 0, end: RECON[p.box] });
        o.blocks.slice(1).forEach((b, i) => {
          expect(b.start).toBe(o.blocks[i]!.end);
          expect(b.end - b.start).toBe(COST[b.id as (typeof FINDINGS)[number]][p.box]);
        });
        expect(o.blocks.at(-1)!.end).toBe(o.hours);
        // Bulunamayan bir bulgunun nedeni ya hesap yokluğudur ya da süre yetmemesidir.
        for (const x of FINDINGS) {
          if (o.missing[x] === 'hesap') expect(COST[x][p.box]).toBeNull();
          if (o.missing[x] === 'sure') expect(o.hours + COST[x][p.box]!).toBeGreaterThan(BUDGET);
        }
      }
    }
  });

  it('sonuçlar kendi saatinde belli olur, geri dönmez; bulunamayanlar ve rapor test bitince yazılır', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const seen = new Set<string>();
      for (let i = 0; i <= 600; i++) {
        const q = i / 600;
        const v = visible(full(p), q);
        expect(v.hour).toBeCloseTo(o.hours * q);
        for (const x of FINDINGS) {
          const s = v.status[x];
          if (seen.has(x)) expect(s).toBe(o.status[x]);
          if (s) {
            seen.add(x);
            expect(s).toBe(o.status[x]);
            if (s === 'bulunamadi') expect(v.done).toBe(true);
            else expect(v.hour).toBeGreaterThanOrEqual(o.at[x] - 1e-9);
          }
        }
        expect(v.report).toBe(q >= 1);
        // Üzerinde çalışılan blok yalnız biri olabilir ve saat onun içindedir.
        if (v.current) {
          const b = o.blocks.find((x) => x.id === v.current)!;
          expect(v.hour).toBeGreaterThanOrEqual(b.start);
          expect(v.hour).toBeLessThan(b.end);
        }
      }
      expect(seen.size).toBe(FINDINGS.length);
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.hour, bos.report, bos.current]).toEqual([0, false, null]);
    expect(Object.values(bos.status).every((s) => s === null)).toBe(true);
  });

  it('ders adımları: tarama, sonra kara, gri ve beyaz kutu', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'tarama', 'kara', 'gri', 'beyaz']);
    expect(LESSON_STAGES.slice(1).map((s) => `${s.p.kind}-${s.p.box}`)).toEqual(['tarama-kara', 'sizma-kara', 'sizma-gri', 'sizma-beyaz']);
    expect(LESSON_STAGES.slice(2).map((s) => outcome(s.p).proven)).toEqual([2, 3, 4]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ kind: 'tarama', box: 'gri' }).stages]) {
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

describe('Sızma testi dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/21-sizma-testi-kesif/sizma-testi-nedir/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { adimlar: string[] } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of SIZMA_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki saatler benzetimden gelir', () => {
    const t = front(tr).adimlar;
    const e = front(en).adimlar;
    const o = (box: Params['box']) => outcome({ kind: 'sizma', box });
    expect(t.tarama!.metin).toContain(`${outcome({ kind: 'tarama', box: 'kara' }).hours} saatte`);
    expect(t.kara!.metin).toContain(`keşif ${RECON.kara} saat`);
    expect(t.kara!.metin).toContain(`test ${o('kara').hours} saatte biter`);
    expect(e.kara!.metin).toContain(`after ${o('kara').hours} hours`);
    const s = shortfall({ kind: 'sizma', box: 'gri' })!;
    expect(t.gri!.metin).toContain(`${s.need} saat gerekir ama ${s.left} saat kalmıştır`);
    expect(e.gri!.metin).toContain(`needs ${s.need} hours but only ${s.left} are left`);
    expect(t.beyaz!.metin).toContain(`${o('beyaz').hours} saatte kanıtlanır`);
    expect(front(tr).cozumluSoru.adimlar.join(' ')).toContain(`= ${o('gri').hours} saat`);
    expect(front(tr).cozumluSoru.adimlar.join(' ')).toContain(`= ${o('beyaz').hours} saattir`);
  });

  it('sorularda doğru cevap: kanıtlama, kaynak kod, mantık hatası, yanlış alarm', () => {
    for (const [text, answers] of [
      [tr, ['kanıtlanır', 'kaynak kod', 'mantık hatası', 'gerçekte olmayan']],
      [en, ['proven', 'source code', 'logic flaw', 'not really exist']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Sızma testi deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = sizmaLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['blocks', 'kinds', 'boxes', 'assets', 'findings', 'statuses', 'rows', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(b.scene.days).toHaveLength(a.scene.days.length);
    expect(a.scene.days).toHaveLength(BUDGET / 8);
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
          const s = sizmaLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(sizmaLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = sizmaLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      expect(r).toContain(`${o.hours} saat`);
      if (p.kind === 'tarama') {
        expect(r).toContain(`${o.possible} olası bulgu`);
        expect(r.includes('SQL injection belirtisini bulur')).toBe(o.status.sql === 'olasi');
      } else {
        expect(r).toContain(`${o.proven} zafiyeti kanıtlar`);
        expect(r.includes('hesabı olmadığı')).toBe(o.missing.idor === 'hesap');
        expect(r.includes('kalmıştır')).toBe(shortfall(p) !== null);
        expect(r.includes('dördü de kanıtlanır')).toBe(o.notFound === 0);
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = sizmaLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Sızma testi sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [SIZMA_WIDE, SIZMA_NARROW] as SizmaLayout[])
      for (const lang of LANGS) {
        const s = sizmaLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [['time', v.timeBox], ...ASSETS.map((a, k) => [a, assetBox(v, k)] as [string, Box]), ['report', v.report]];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Süre kutusu: başlık ile saat yan yana sığar; çubuk ve gün yazıları kutunun içindedir.
        const heads = [s.time, ...Object.values(s.kinds).flatMap((k) => Object.values(s.boxes).map((b) => `${k}, ${b}`))];
        const hours = textWidth(s.hours.replace('{h}', '32').replace('{b}', '32'), fs - 1);
        for (const h of heads) if (textWidth(h, fs) + hours + 12 > inner(v.timeBox)) problems.push(`${tag} ${h} saatle çakışır`);
        if (v.bar[0] < v.timeBox[0] || v.bar[1] > v.timeBox[1] || v.bar[2] <= rowY(v, v.timeBox, 0) || v.bar[3] + fs + 2 > v.timeBox[3]) problems.push(`${tag} çubuk kutunun dışında`);
        for (const d of s.days) if (textWidth(d, fs - 2) > hourX(v, 8) - hourX(v, 0) - 4) problems.push(`${tag} ${d} sığmaz`);
        for (const [k, a] of ASSETS.entries()) {
          const b = assetBox(v, k);
          if (textWidth(s.assets[a], fs) + fs > inner(b)) problems.push(`${tag} ${s.assets[a]} sığmaz`);
          const own = FINDINGS.filter((x) => ASSET_OF[x] === a);
          for (const x of own) if (textWidth(s.findings[x], fs - 1) > inner(b)) problems.push(`${tag} ${s.findings[x]} sığmaz`);
          if (rowY(v, b, 2 * own.length - 1) + fs + 1 + 4 > b[3]) problems.push(`${tag} ${a} satırları taşar`);
        }
        for (const t of [...Object.values(s.statuses), s.waiting]) if (textWidth(t, fs - 2) > inner(assetBox(v, 0))) problems.push(`${tag} ${t} sığmaz`);
        // Rapor iki sütundur; her satır kendi sütununa sığar.
        const col = (v.report[1] - v.report[0]) / 2 - v.pad;
        for (const t of [...Object.values(s.rows).map((x) => x.replace('{n}', '4')), s.empty]) if (textWidth(t, fs - 1) > col) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.report, 2) + 4 > v.report[3]) problems.push(`${tag} rapor satırları taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(SIZMA_NARROW.height).toBeLessThanOrEqual(290);
  });
});
