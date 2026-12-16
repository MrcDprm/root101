import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { mutexLabTexts } from '../src/i18n/mutex-deney.ts';
import { MUTEX_PARTS } from '../src/components/sahneler/MutexSahnesi.tsx';
import {
  ALL_PARAMS,
  broken,
  cellW,
  CODE,
  CS,
  experiment,
  frameAt,
  IMPLS,
  LESSON_STAGES,
  lesson,
  linesOf,
  MAX_TICKS,
  MUTEX_NARROW,
  MUTEX_WIDE,
  QUANTUM,
  rowY,
  simulate,
  textWidth,
  THREADS,
  visible,
  type Act,
  type Box,
  type MutexLayout,
  type Params,
  type Stage,
} from '../src/lib/mutex.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
// Sayı metinde tek başına geçmeli: P2 ya da İP1 gibi adlardaki rakam sayılmaz. Birim verilirse sayının hemen önünde ya
// da arkasında durmalı, örneğin 8 adımda, at step 8 ya da wasted wakeups: 1.
const num = (n: number, unit = '') =>
  new RegExp(unit ? `(?<![\\p{L}\\p{N}])${n}\\.? (${unit})|(${unit})\\p{L}*:? ${n}(?!\\p{N})` : `(?<![\\p{L}\\p{N}])${n}(?!\\p{N})`, 'iu');
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.impl}-${p.cores}`;
const seq = (p: Params) => simulate(p).ticks.map((t) => t.acts.map((a) => a ?? '-').join('/'));
const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;

describe('Kilit ve mutex benzetimi', () => {
  it('elle hesaplanan sıralar: bitiş, dönme ve içerideki en fazla iş parçacığı', () => {
    expect(ALL_PARAMS.map((p) => [key(p), simulate(p).finish, simulate(p).spins, simulate(p).maxInside])).toEqual([
      ['bayrak-1', 13, 3, 1],
      ['bayrak-2', 5, 0, 2],
      ['tas-1', 11, 3, 1],
      ['tas-2', 8, 4, 1],
      ['mutex-1', 10, 0, 1],
      ['mutex-2', 9, 0, 1],
    ]);
    expect(seq({ impl: 'bayrak', cores: 2 })).toEqual(['oku/oku', 'yaz/yaz', 'is/is', 'is/is', 'ac/ac']);
    expect(seq({ impl: 'tas', cores: 1 })).toEqual(['tas/-', 'is/-', 'is/-', '-/don', '-/don', '-/don', 'ac/-', '-/tas', '-/is', '-/is', '-/ac']);
    expect(seq({ impl: 'mutex', cores: 2 })).toEqual(['tas/uyu', 'is/-', 'is/-', 'ac/-', '-/uyan', '-/tas', '-/is', '-/is', '-/ac']);
    expect(MAX_TICKS).toBe(13);
    expect(IMPLS.map((impl) => broken({ impl, cores: 2 }))).toEqual([true, false, false]);
  });

  it('her ayarda kurallar: kilit tutarlı, bölünmez kilitlerde içeride en fazla biri, uyuyan çalışmaz, herkes biter', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      const done: Act[][] = [[], []];
      let asleep = [false, false];
      for (const tick of r.ticks) {
        const s = tick.after;
        if (p.cores === 1) expect(tick.acts.filter((a) => a !== null), tag).toHaveLength(1);
        THREADS.forEach((t) => {
          const a = tick.acts[t];
          // Uyuyan iş parçacığı bir adımda hiçbir şey yapmaz; uyanmadan kilidi denemez.
          if (asleep[t]) expect(a === null || a === 'uyan', tag).toBe(true);
          if (a) done[t]!.push(a);
        });
        asleep = THREADS.map((t) => s.sleeping.includes(t));
        // Kilit doluysa içeride biri vardır; içeride biri varsa kilit doludur.
        expect(s.lock === 1, tag).toBe(s.inside.length > 0);
        if (p.impl !== 'bayrak') expect(s.inside.length, tag).toBeLessThanOrEqual(1);
        if (p.impl !== 'mutex') expect(s.sleeping).toEqual([]);
      }
      for (const t of THREADS) {
        expect(done[t]!.filter((a) => a === 'is'), tag).toHaveLength(CS);
        expect(done[t]!.at(-1), tag).toBe('ac');
      }
      expect(r.ticks.at(-1)!.after.state).toEqual(['bitti', 'bitti']);
      expect(r.spins).toBe(r.ticks.flatMap((t) => t.acts).filter((a) => a === 'don').length);
      // Tek çekirdekte dönme bir zaman dilimini geçmez; mutex hiç dönmez.
      if (p.cores === 1) expect(r.spins, tag).toBeLessThanOrEqual(QUANTUM);
      if (p.impl === 'mutex') expect(r.spins).toBe(0);
    }
  });

  it('ders adımları: bayrak bozulur, iki çekirdekte dönmek hızlıdır, tek çekirdekte dönmek boşa gider, mutex uyur', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'bayrak', 'tas-iki', 'tas-tek', 'mutex']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum')).toMatchObject({ k: 0, now: { lock: 0, inside: [] } });
    expect(at('bayrak', 2 / 5).now.inside).toEqual([0, 1]);
    expect(at('tas-iki', 2 / 8).now).toMatchObject({ inside: [0], state: ['calisiyor', 'donuyor'] });
    expect(at('mutex', 4 / 10).now).toMatchObject({ sleeping: [1], state: ['hazir', 'uyuyor'] });
    // İki çekirdekte uyuyup uyanmak dönmekten bir adım uzun sürer; tek çekirdekte mutex daha önce biter.
    expect(simulate({ impl: 'mutex', cores: 2 }).finish - simulate({ impl: 'tas', cores: 2 }).finish).toBe(1);
    expect(simulate({ impl: 'mutex', cores: 1 }).finish).toBeLessThan(simulate({ impl: 'tas', cores: 1 }).finish);
    for (const id of ['bayrak', 'tas-iki', 'tas-tek', 'mutex']) expect(at(id).done).toBe(true);
  });

  it('kod satırları: her adımın vurguladığı satır o kilidin kodunda var', () => {
    const acts: Act[] = ['oku', 'yaz', 'tas', 'don', 'uyu', 'uyan', 'is', 'ac'];
    for (const p of ALL_PARAMS)
      for (const tick of simulate(p).ticks)
        for (const a of tick.acts) if (a) for (const i of linesOf(p.impl, a)) expect(i, `${key(p)} ${a}`).toBeGreaterThanOrEqual(0);
    expect(acts).toHaveLength(8);
    expect(Math.max(...IMPLS.map((i) => CODE[i].length))).toBe(5);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ impl: 'mutex', cores: 2 }).stages]) {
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

describe('Kilit ve mutex dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/mutex/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of MUTEX_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kurulum!.metin).toMatch(num(CS, 'adım|step'));
      for (const id of ['tas-iki', 'tas-tek', 'mutex']) expect(a[id]!.metin, id).toMatch(num(simulate(lessonP(id)).finish, 'adım|step'));
      expect(a['tas-iki']!.metin).toMatch(num(simulate(lessonP('tas-iki')).spins, 'adım|step'));
      expect(a['tas-tek']!.metin).toMatch(num(simulate(lessonP('tas-tek')).spins, 'adım|step'));
      expect(front(text).cozumluSoru.cevap).toMatch(num(simulate({ impl: 'tas', cores: 1 }).spins, 'adım|step'));
      expect(simulate({ impl: 'tas', cores: 1 }).spins).toBe(QUANTUM);
    }
  });

  it('sorularda doğru cevap: iki 0 okuma, bölünmez, boşa harcama, dönen kilit', () => {
    for (const [text, answers] of [
      [tr, ['0 okuyup', 'bölünmez', 'boşa', 'Dönen kilit']],
      [en, ['read 0', 'indivisible', 'wastes', 'spinlock']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Kilit ve mutex deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = mutexLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['states', 'ops', 'titles', 'value', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const i of IMPLS) {
      expect(keysOf(b.scene.code[i])).toEqual(keysOf(a.scene.code[i]));
      expect(keysOf(a.scene.code[i])).toEqual([...CODE[i]].sort());
    }
    for (const k of ['impls', 'coreNames'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = mutexLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(mutexLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin bitişini ve dönme sayısını söyler', () => {
    for (const lang of LANGS) {
      const s = mutexLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const [h, b] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
        expect(h).toMatch(num(CS, 'adım|step'));
        if (p.cores === 1) expect(h).toMatch(num(QUANTUM, 'adım|step'));
        if (r.maxInside > 1) expect(b).toContain(lang === 'tr' ? 'aynı anda' : 'at once');
        else expect(b).toMatch(num(r.finish, 'adım|step'));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = mutexLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Kilit ve mutex sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [MUTEX_WIDE, MUTEX_NARROW] as MutexLayout[])
      for (const lang of LANGS) {
        const s = mutexLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['ip1', v.threads[0]],
          ['ip2', v.threads[1]],
          ['lock', v.lock],
          ['chart', v.chart],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        for (const b of v.threads) {
          fits(b, [fill(s.thread, { n: 2 })], fs, 'başlık');
          fits(b, Object.values(s.states), fs - 1, 'durum');
          for (const i of IMPLS) fits(b, Object.values(s.code[i]), fs - 2, `kod ${i}`);
          if (rowY(v, b, 2 + 4) + 5 > b[3]) problems.push(`${tag} iş parçacığı satırları taşar`);
        }
        const L = v.lock;
        fits(L, [...Object.values(s.titles), ...Object.values(s.value).map((x) => fill(x, { v: 1 }))], fs, 'kilit');
        fits(L, [fill(s.inside, { n: 2 }), s.both, s.free, fill(s.sleeper, { n: 2 }), s.noSleeper], fs - 2, 'kilit');
        if (rowY(v, L, 3) + 5 > L[3]) problems.push(`${tag} kilit satırları taşar`);
        const cw = cellW(v);
        for (const op of Object.values(s.ops)) if (textWidth(op, fs - 3) > cw - 3) problems.push(`${tag} çizelge: ${op} sığmaz`);
        if (textWidth(fill(s.short, { n: 2 }), fs - 2) + 2 > v.label) problems.push(`${tag} çizelge satır adı`);
        fits(v.result, [s.start, fill(s.running, { k: 13, n: 13 }), ...Object.values(s.end).map((x) => fill(x, { n: 13, s: 4 }))], fs - 1, 'sonuç');
        if (rowY(v, v.result, 0) + 4 > v.result[3]) problems.push(`${tag} sonuç satırı taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(MUTEX_NARROW.height).toBeLessThanOrEqual(290);
  });
});
