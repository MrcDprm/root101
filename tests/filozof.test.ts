import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { filozofLabTexts } from '../src/i18n/filozof-deney.ts';
import { FILOZOF_PARTS } from '../src/components/sahneler/FilozofSahnesi.tsx';
import {
  ALL_PARAMS,
  cellW,
  chartRowH,
  EAT,
  experiment,
  FILOZOF_NARROW,
  FILOZOF_WIDE,
  forkOrder,
  frameAt,
  LESSON_STAGES,
  left,
  lesson,
  longestWait,
  MAX_TICKS,
  N,
  PHILOSOPHERS,
  right,
  rowY,
  RULES,
  SEATS,
  simulate,
  textWidth,
  visible,
  type Box,
  type FilozofLayout,
  type Params,
  type Stage,
} from '../src/lib/filozof.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
// Sayı metinde tek başına geçmeli: P2 ya da İP1 gibi adlardaki rakam sayılmaz. Birim verilirse sayının hemen önünde ya
// da arkasında durmalı, örneğin 8 adımda, at step 8 ya da wasted wakeups: 1.
const num = (n: number, unit = '') =>
  new RegExp(unit ? `(?<![\\p{L}\\p{N}])${n}\\.? (${unit})|(${unit})\\p{L}*:? ${n}(?!\\p{N})` : `(?<![\\p{L}\\p{N}])${n}(?!\\p{N})`, 'iu');
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.strategy}-${p.start}`;
const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;

describe('Filozof benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(ALL_PARAMS.map((p) => { const r = simulate(p); return [key(p), r.outcome, r.ticks.length, r.maxEating, r.waits.join(',')]; })).toEqual([
      ['saf-ayni', 'kilitlenme', 2, 0, '1,1,1,1,1'],
      ['saf-kademeli', 'tamam', 10, 2, '0,2,0,3,2'],
      ['sira-ayni', 'tamam', 17, 1, '9,6,3,0,13'],
      ['sira-kademeli', 'tamam', 11, 2, '0,2,0,4,3'],
      ['garson-ayni', 'tamam', 16, 1, '9,6,3,0,12'],
      ['garson-kademeli', 'tamam', 10, 2, '0,2,0,3,2'],
      ['ikisi-ayni', 'tamam', 9, 2, '0,3,0,3,6'],
      ['ikisi-kademeli', 'tamam', 9, 2, '0,2,0,3,2'],
    ]);
    expect(MAX_TICKS).toBe(17);
    expect(forkOrder('sira', 4)).toEqual([0, 4]);
    expect(forkOrder('saf', 4)).toEqual([4, 0]);
  });

  it('her ayarda kurallar: çatal tek elde, yiyen iki çatalını tutar, komşular aynı anda yemez, garsonda masada en çok dört kişi', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      const ate = PHILOSOPHERS.map(() => 0);
      for (const t of r.ticks) {
        const eating = PHILOSOPHERS.filter((i) => t.acts[i] === 'ye');
        for (const i of eating) {
          ate[i]!++;
          // Yediği adımın başında iki çatal da ondaydı; yemek bitince bırakır.
          expect(eating, tag).not.toContain((i + 1) % N);
        }
        for (const i of PHILOSOPHERS) {
          const held = t.after.forks.filter((h) => h === i).length;
          if (t.after.states[i] === 'yiyor') expect(held, `${tag} ${i}`).toBe(2);
          if (t.after.states[i] === 'bitti' || t.after.states[i] === 'dusunuyor') expect(held, `${tag} ${i}`).toBe(0);
        }
        expect(t.after.seated, tag).toBeLessThanOrEqual(SEATS);
        if (p.strategy === 'ikisi') for (const i of PHILOSOPHERS) expect(t.after.forks.filter((h) => h === i).length, tag).not.toBe(1);
      }
      if (r.outcome === 'tamam') expect(ate, tag).toEqual(PHILOSOPHERS.map(() => EAT));
      // Kilitlenmede herkes tam bir çatal tutar ve döngü kurulur.
      else {
        const last = r.ticks[r.ticks.length - 1]!.after;
        expect(last.forks, tag).toEqual(PHILOSOPHERS.map((i) => i));
        for (const i of PHILOSOPHERS) expect(last.forks[right(i)], tag).toBe((i + 1) % N);
      }
      // Kilitlenme yalnız saf yöntemde ve aynı anda acıkınca olur.
      if (r.outcome === 'kilitlenme') expect(tag).toBe('saf-ayni');
    }
    expect(left(0)).toBe(0);
  });

  it('ders adımları ve zaman çizelgesi', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'saf', 'kademeli', 'sira', 'garson', 'ikisi']);
    expect(visible(LESSON_STAGES[0]!, 1)).toMatchObject({ k: 0, now: { forks: [null, null, null, null, null] } });
    expect(visible(LESSON_STAGES[1]!, 1)).toMatchObject({ done: true, now: { forks: [0, 1, 2, 3, 4] } });
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ strategy: 'garson', start: 'kademeli' }).stages]) {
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

describe('Filozof dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/yemek-yiyen-filozoflar/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of FILOZOF_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const [text, short] of [
      [tr, 'F'],
      [en, 'P'],
    ] as const) {
      const a = front(text).adimlar;
      expect(a.saf!.metin).toMatch(num(simulate(lessonP('saf')).ticks.length, 'adım|step'));
      expect(a.kademeli!.metin).toMatch(num(simulate(lessonP('kademeli')).ticks.length, 'adım|step'));
      const sira = simulate(lessonP('sira'));
      expect(a.sira!.metin).toMatch(num(sira.ticks.length, 'adım|step'));
      expect(a.sira!.metin).toContain(`${short}${longestWait(sira).who + 1}`);
      expect(a.sira!.metin).toMatch(num(longestWait(sira).w, 'adım|step'));
      expect(a.garson!.metin).toMatch(num(SEATS));
      expect(a.garson!.metin).toMatch(num(simulate(lessonP('garson')).ticks.length, 'adım|step'));
      expect(a.ikisi!.metin).toMatch(num(simulate(lessonP('ikisi')).maxEating, 'filozof|philosopher'));
      expect(a.ikisi!.metin).toMatch(num(simulate(lessonP('ikisi')).ticks.length, 'adım|step'));
    }
  });

  it('sorularda doğru cevap: döngü, döngüsel bekleme, dört, zamanlama', () => {
    for (const [text, answers] of [
      [tr, ['döngüsel bekleme', 'Döngüsel', '4', 'zamanlamaya']],
      [en, ['circular wait', 'Circular', '4', 'timing']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
      for (const q of qs) for (const x of q.secenekler) expect(typeof x).toBe('string');
    }
  });
});

describe('Filozof deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = filozofLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['titles', 'rules', 'legend', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['strategies', 'starts', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.scene.end)).toEqual(keysOf(a.controls.cells));
    expect(keysOf(a.scene.rules)).toEqual([...new Set(Object.values(RULES).flat())].sort());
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
          const s = filozofLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(filozofLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    for (const lang of LANGS) {
      const s = filozofLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const b = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
        expect(b, key(p)).toMatch(num(r.ticks.length, 'adım|step'));
        if (r.outcome === 'tamam') expect(b, key(p)).toMatch(num(longestWait(r).w, 'adım|step'));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = filozofLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Filozof sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; masa ve her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [FILOZOF_WIDE, FILOZOF_NARROW] as FilozofLayout[])
      for (const lang of LANGS) {
        const s = filozofLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['table', v.table],
          ['rule', v.rule],
          ['chart', v.chart],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const T = v.table;
        const half = Math.min(T[1] - T[0], T[3] - T[2]) / 2;
        if (v.ring + v.seat + 4 > half) problems.push(`${tag} masa kutuya sığmaz`);
        if (2 * v.ring * Math.sin(Math.PI / N) < 2 * v.seat + 6) problems.push(`${tag} filozoflar üst üste`);
        if (v.fork + v.forkLen / 2 > v.ring - v.seat - 2) problems.push(`${tag} çatal filozofa değer`);
        if (textWidth(fill(s.short, { n: 5 }), fs - 1) > 2 * v.seat - 4) problems.push(`${tag} filozof adı sığmaz`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (w: number, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > w) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        const K = v.rule;
        fits(inner(K), Object.values(s.titles), fs, 'kural başlığı');
        fits(inner(K), Object.values(s.rules), fs - 1, 'kural');
        fits(inner(K), [fill(s.seats, { k: 4, s: 4 })], fs - 1, 'yer');
        for (const pair of [
          [s.legend.think, s.legend.take],
          [s.legend.wait, s.legend.eat],
        ])
          if (pair.reduce((w, t) => w + (fs - 3) + 4 + textWidth(t, fs - 2) + 12, 0) > inner(K)) problems.push(`${tag} açıklama sığmaz`);
        if (rowY(v, K, 8) + 4 > K[3]) problems.push(`${tag} kural satırları taşar`);
        if (Math.max(...Object.values(RULES).map((x) => x.length)) > 5) problems.push(`${tag} kural satırı fazla`);
        if (chartRowH(v) < fs - 3) problems.push(`${tag} çizelge satırı alçak`);
        if (cellW(v) < 6) problems.push(`${tag} çizelge hücresi dar`);
        if (textWidth(fill(s.short, { n: 5 }), fs - 3) + 4 > v.label) problems.push(`${tag} çizelge satır adı`);
        fits(inner(v.result), [s.start, fill(s.running, { k: 17, n: 17 }), ...Object.values(s.end).map((x) => fill(x, { n: 17, w: 13 }))], fs - 1, 'sonuç');
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
        if (v.footY > v.height - 2) problems.push(`${tag} alt satır sahne dışında`);
      }
    expect(problems).toEqual([]);
    expect(FILOZOF_NARROW.height).toBeLessThanOrEqual(290);
  });
});
