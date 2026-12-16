import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { ureticiLabTexts } from '../src/i18n/uretici-deney.ts';
import { URETICI_PARTS } from '../src/components/sahneler/UreticiSahnesi.tsx';
import {
  ALL_PARAMS,
  cellW,
  CONSUMER_CODE,
  consumerLine,
  DURATION,
  experiment,
  frameAt,
  ITEMS,
  LESSON_STAGES,
  lesson,
  MAX_TICKS,
  PRODUCER_CODE,
  producerLine,
  rowY,
  simulate,
  textWidth,
  URETICI_NARROW,
  URETICI_WIDE,
  visible,
  type Box,
  type Params,
  type Stage,
  type UreticiLayout,
} from '../src/lib/uretici.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
// Sayı metinde tek başına geçmeli: P2 ya da İP1 gibi adlardaki rakam sayılmaz. Birim verilirse sayının hemen önünde ya
// da arkasında durmalı, örneğin 8 adımda, at step 8 ya da wasted wakeups: 1.
const num = (n: number, unit = '') =>
  new RegExp(unit ? `(?<![\\p{L}\\p{N}])${n}\\.? (${unit})|(${unit})\\p{L}*:? ${n}(?!\\p{N})` : `(?<![\\p{L}\\p{N}])${n}(?!\\p{N})`, 'iu');
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.order}-${p.pace}-${p.size}`;
const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;

describe('Üretici tüketici benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(ALL_PARAMS.map((p) => { const r = simulate(p); return [key(p), r.outcome, r.ticks.length, r.producerWait, r.consumerWait, r.maxFull, r.done]; })).toEqual([
      ['dogru-uretici-1', 'tamam', 26, 8, 2, 1, 6],
      ['dogru-uretici-2', 'tamam', 26, 4, 2, 2, 6],
      ['dogru-esit-1', 'tamam', 21, 0, 3, 1, 6],
      ['dogru-esit-2', 'tamam', 21, 0, 3, 1, 6],
      ['dogru-tuketici-1', 'tamam', 26, 0, 14, 1, 6],
      ['dogru-tuketici-2', 'tamam', 26, 0, 14, 1, 6],
      ['ters-uretici-1', 'kilitlenme', 7, 2, 3, 1, 1],
      ['ters-uretici-2', 'kilitlenme', 11, 2, 3, 2, 2],
      ['ters-esit-1', 'tamam', 21, 0, 3, 1, 6],
      ['ters-esit-2', 'tamam', 21, 0, 3, 1, 6],
      ['ters-tuketici-1', 'tamam', 26, 0, 14, 1, 6],
      ['ters-tuketici-2', 'tamam', 26, 0, 14, 1, 6],
    ]);
    const tr = (p: Params) => simulate(p).ticks.map((t) => `${t.producer?.[0] ?? '-'}${t.made ?? ''}/${t.consumer?.[0] ?? '-'}${t.used ?? ''}`).join(' ');
    expect(tr({ size: 1, pace: 'uretici', order: 'ters' })).toBe('u1/d k1/d u2/a1 k2/i1 u3/i1 b3/i1 b3/k');
    expect(MAX_TICKS).toBe(26);
  });

  it('her ayarda kurallar: tampondaki öğe koyulan eksi alınan kadar ve tamponu aşmaz, bekleme yalnız semafor sıfırken, mutex tutulurken kimse almaz, öğeler sırayla akar, kilitlenme yalnız ters sırada', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      const taken: number[] = [];
      const put: number[] = [];
      let before = r.initial;
      let holding = false;
      r.ticks.forEach((t, k) => {
        const s = t.after;
        if (t.producer === 'koy') put.push(t.made!);
        if (t.consumer === 'al') taken.push(t.used!);
        // Tampondaki öğe sayısı semafor değerlerinden değil, koyma ve alma işlerinden hesaplanır.
        const inBuffer = put.length - taken.length;
        expect(inBuffer, tag).toBeGreaterThanOrEqual(0);
        expect(inBuffer, tag).toBeLessThanOrEqual(p.size);
        expect(s.slots.filter((x) => x !== null).length, tag).toBe(inBuffer);
        expect([s.full, s.empty], tag).toEqual([inBuffer, p.size - inBuffer]);
        // wait yalnız semafor sıfırken uyutur; mutex bekleyen tüketici yalnız üretici mutex'i tutarken bekler.
        if (t.producer === 'bos') expect(before.empty, tag).toBe(0);
        if (t.consumer === 'dolu') expect(before.full, tag).toBe(0);
        if (t.consumer === 'kilit') expect(before.mutexHeld, tag).toBe(true);
        // Mutex adım başında tutuluyorsa tüketici tampona dokunamaz.
        if (before.mutexHeld) expect(t.consumer, tag).not.toBe('al');
        // Tüketici elindeki öğeyi bitirmeden yenisini almaz.
        if (t.consumer === 'al') {
          expect(holding, tag).toBe(false);
          holding = true;
        }
        if (t.consumer !== 'isle' && t.consumer !== 'al') expect(holding, tag).toBe(false);
        if (p.order === 'dogru') expect(s.mutexHeld, tag).toBe(false);
        before = s;
        // İşlemenin son adımında öğe biter.
        const next = r.ticks[k + 1];
        if (t.consumer === 'isle' && (!next || next.consumer !== 'isle' || next.used !== t.used)) holding = false;
      });
      // Öğeler üretildiği sırayla ve bir kez alınır.
      expect(put, tag).toEqual(Array.from({ length: put.length }, (_, i) => i + 1));
      expect(taken, tag).toEqual(put.slice(0, taken.length));
      if (r.outcome === 'tamam') expect(taken.length, tag).toBe(ITEMS);
      else expect(p.order, tag).toBe('ters');
      // Üretme ve işleme süreleri seçilen hıza uyar.
      const { make, use } = DURATION[p.pace];
      expect(r.ticks.filter((t) => t.producer === 'uret').length, tag).toBe(make * put.length + (r.outcome === 'kilitlenme' ? make : 0));
      if (r.outcome === 'tamam') expect(r.ticks.filter((t) => t.consumer === 'isle').length, tag).toBe(use * ITEMS);
    }
  });

  it('kod satırları: her iş kodda doğru satırı gösterir', () => {
    expect(PRODUCER_CODE('dogru')[producerLine('bos', 'dogru')!]).toBe('waitEmpty');
    expect(PRODUCER_CODE('ters')[producerLine('bos', 'ters')!]).toBe('waitEmpty');
    expect(PRODUCER_CODE('ters').indexOf('waitMutex')).toBeLessThan(PRODUCER_CODE('ters').indexOf('waitEmpty'));
    expect(PRODUCER_CODE('dogru').indexOf('waitEmpty')).toBeLessThan(PRODUCER_CODE('dogru').indexOf('waitMutex'));
    expect(CONSUMER_CODE[consumerLine('kilit')!]).toBe('waitMutex');
    expect(CONSUMER_CODE[consumerLine('dolu')!]).toBe('waitFull');
    expect(CONSUMER_CODE[consumerLine('al')!]).toBe('take');
  });

  it('ders adımları ve zaman çizelgesi', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'esit', 'hizli', 'tampon', 'ters']);
    expect(visible(LESSON_STAGES[0]!, 1)).toMatchObject({ k: 0, now: { empty: 2, full: 0, slots: [null, null] } });
    expect(visible(LESSON_STAGES[4]!, 1)).toMatchObject({ done: true, now: { mutexHeld: true, empty: 0, full: 2 } });
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ size: 1, pace: 'tuketici', order: 'dogru' }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          const k = visible(fr.stage, fr.q).k;
          expect(k).toBeGreaterThanOrEqual(last);
          last = k;
        }
        expect(visible(stages[step] as Stage, 1).done).toBe(true);
      }
    }
  });
});

describe('Üretici tüketici dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/uretici-tuketici/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of URETICI_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kurulum!.metin).toMatch(num(ITEMS));
      expect(a.kurulum!.metin).toMatch(num(lessonP('kurulum').size, 'yuva|slot'));
      expect(a.esit!.metin).toMatch(num(simulate(lessonP('esit')).ticks.length, 'adım|step'));
      expect(a.hizli!.metin).toMatch(num(simulate(lessonP('hizli')).producerWait, 'adım|step'));
      expect(a.tampon!.metin).toMatch(num(simulate(lessonP('tampon')).producerWait, 'adım|step'));
      expect(a.tampon!.metin).toMatch(num(simulate(lessonP('tampon')).ticks.length, 'adım|step'));
      expect(simulate(lessonP('tampon')).ticks.length).toBe(simulate(lessonP('hizli')).ticks.length);
      expect(a.ters!.metin).toMatch(num(simulate(lessonP('ters')).ticks.length, 'adım|step'));
    }
  });

  it('sorularda doğru cevap: uyur, bos N, kilitlenme, yavaş taraf', () => {
    for (const [text, answers] of [
      [tr, ['uyur', 'bos = N', 'kilitlenme', 'yavaş taraf']],
      [en, ['sleeps', 'empty = N', 'deadlock', 'slower side']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Üretici tüketici deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = ureticiLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['code', 'legend', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['sizes', 'paces', 'orders', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.scene.end)).toEqual(keysOf(a.controls.cells));
    expect(keysOf(a.scene.code)).toEqual([...new Set([...PRODUCER_CODE('dogru'), ...CONSUMER_CODE])].sort());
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
          const s = ureticiLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(ureticiLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    for (const lang of LANGS) {
      const s = ureticiLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const b = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
        expect(b, key(p)).toMatch(num(r.ticks.length, 'adım|step'));
        if (r.outcome === 'tamam') expect(b, key(p)).toMatch(num(r.producerWait > 0 ? r.producerWait : r.consumerWait, 'adım|step'));
        else expect(b, key(p)).toMatch(num(r.done));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = ureticiLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Üretici tüketici sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [URETICI_WIDE, URETICI_NARROW] as UreticiLayout[])
      for (const lang of LANGS) {
        const s = ureticiLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['producer', v.producer],
          ['buffer', v.buffer],
          ['consumer', v.consumer],
          ['chart', v.chart],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (w: number, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > w) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        for (const b of [v.producer, v.consumer]) {
          fits(inner(b), [s.producer, s.consumer], fs, 'kod başlığı');
          fits(inner(b), Object.values(s.code), fs - 1, 'kod');
          if (rowY(v, b, 6) + 4 > b[3]) problems.push(`${tag} kod satırları taşar`);
        }
        const B = v.buffer;
        fits(inner(B), [fill(s.buffer, { k: 2 })], fs, 'tampon');
        fits(inner(B), [s.empty, s.full, s.mutex].map((x) => fill(x, { v: 2 })), fs - 1, 'semafor');
        if (rowY(v, B, 6) + 4 > B[3]) problems.push(`${tag} tampon satırları taşar`);
        if (rowY(v, B, 0) + 6 + 2 * v.lineH > rowY(v, B, 4) - fs) problems.push(`${tag} yuvalar sayaçlara biner`);
        if (v.label < textWidth(s.consumer, fs - 2) + 4) problems.push(`${tag} çizelge satır adı`);
        if (cellW(v) < textWidth('6', fs - 3) + 3) problems.push(`${tag} çizelge hücresi dar`);
        const C = v.chart;
        if (C[2] + v.pad + 3 * v.rowH > C[3]) problems.push(`${tag} çizelge satırları taşar`);
        const legendW = Object.values(s.legend).reduce((w, t) => w + (fs - 3) + 4 + textWidth(t, fs - 2) + 14, 0);
        if (C[0] + v.pad + v.label + legendW > C[1]) problems.push(`${tag} açıklama sığmaz`);
        fits(inner(v.result), [fill(s.start, { i: 6 }), fill(s.running, { k: 26, n: 26 }), fill(s.waits, { pw: 14, cw: 14 }), ...Object.values(s.end).map((x) => fill(x, { d: 6, n: 26 }))], fs - 1, 'sonuç');
        if (rowY(v, v.result, 1) + 4 > v.result[3]) problems.push(`${tag} sonuç satırları taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(URETICI_NARROW.height).toBeLessThanOrEqual(290);
  });
});
