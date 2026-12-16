import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { semaforLabTexts } from '../src/i18n/semafor-deney.ts';
import { SEMAFOR_PARTS } from '../src/components/sahneler/SemaforSahnesi.tsx';
import {
  ALL_PARAMS,
  cellW,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  MAX_SLOTS,
  MAX_TICKS,
  rowY,
  SEMAFOR_NARROW,
  SEMAFOR_WIDE,
  simulate,
  textWidth,
  THREADS,
  USE,
  visible,
  type Box,
  type Params,
  type SemaforLayout,
  type Stage,
} from '../src/lib/semafor.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
// Sayı metinde tek başına geçmeli: P2 ya da İP1 gibi adlardaki rakam sayılmaz. Birim verilirse sayının hemen önünde ya
// da arkasında durmalı, örneğin 8 adımda, at step 8 ya da wasted wakeups: 1.
const num = (n: number, unit = '') =>
  new RegExp(unit ? `(?<![\\p{L}\\p{N}])${n}\\.? (${unit})|(${unit})\\p{L}*:? ${n}(?!\\p{N})` : `(?<![\\p{L}\\p{N}])${n}(?!\\p{N})`, 'iu');
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.size}-${p.mistake}`;
const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;

describe('Semafor benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(ALL_PARAMS.map((p) => [key(p), simulate(p).ticks.length, simulate(p).maxUsers, simulate(p).stuck.length, simulate(p).final, simulate(p).outcome])).toEqual([
      ['1-yok', 13, 1, 0, 1, 'tamam'],
      ['1-unutur', 5, 1, 3, 0, 'takildi'],
      ['1-fazla', 10, 2, 0, 2, 'asim'],
      ['2-yok', 7, 2, 0, 2, 'tamam'],
      ['2-unutur', 9, 2, 0, 1, 'sizinti'],
      ['2-fazla', 7, 2, 0, 3, 'sisme'],
      ['3-yok', 6, 3, 0, 3, 'tamam'],
      ['3-unutur', 6, 3, 0, 2, 'sizinti'],
      ['3-fazla', 6, 3, 0, 4, 'sisme'],
    ]);
    expect(simulate({ size: 2, mistake: 'yok' }).ticks.map((t) => t.acts.map((a) => a ?? '-').join('/'))).toEqual([
      'al/al/bekle/bekle',
      'is/is/sira/sira',
      'is/is/sira/sira',
      'is/ver/sira/sira',
      'ver/-/is/sira',
      '-/-/is/is',
      '-/-/ver/ver',
    ]);
    expect([MAX_TICKS, MAX_SLOTS]).toEqual([13, 3]);
  });

  it('her ayarda kurallar: değer hiç eksiye inmez, kuyruk varken değer sıfırdır, hatasız semaforda kullanıcı havuzu aşmaz', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      const used = THREADS.map(() => 0);
      for (const tick of r.ticks) {
        const s = tick.after;
        expect(s.value, tag).toBeGreaterThanOrEqual(0);
        if (s.queue.length > 0) expect(s.value, tag).toBe(0);
        const users = s.slots.filter((x) => x !== null);
        expect(new Set(users).size).toBe(users.length);
        if (p.mistake === 'yok') expect(users.length, tag).toBeLessThanOrEqual(p.size);
        // Kuyruktaki iş parçacığı bağlantı tutmaz.
        for (const t of s.queue) expect(users).not.toContain(t);
        THREADS.forEach((t) => {
          if (tick.acts[t] === 'is') used[t]!++;
        });
      }
      // Takılmayan her iş parçacığı bağlantıyı tam süresince kullanır.
      THREADS.forEach((t) => expect(used[t], `${tag} ${t}`).toBe(r.stuck.includes(t) ? 0 : USE[t]));
      if (p.mistake === 'yok') expect(r.final).toBe(p.size);
      if (p.mistake === 'unutur') expect(r.final).toBe(p.size - 1);
      if (p.mistake === 'fazla' && r.outcome !== 'asim') expect(r.final).toBe(p.size + 1);
      // Fazla kullanıcı yalnız tek bağlantılı havuzda olur; metinler buna göre tekil yazılır.
      if (r.outcome === 'asim') expect(p.size).toBe(1);
    }
  });

  it('ders adımları: sayan, ikili, unutulan ve fazladan signal', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'sayan', 'ikili', 'unutur', 'fazla']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum').now).toMatchObject({ value: 2, queue: [], slots: [null, null] });
    expect(at('sayan', 1 / 7).now).toMatchObject({ value: 0, queue: [2, 3], slots: [0, 1] });
    expect(at('ikili', 1 / 13).now).toMatchObject({ value: 0, queue: [1, 2, 3] });
    expect(at('unutur')).toMatchObject({ done: true, now: { value: 0, queue: [1, 2, 3] } });
    expect(at('fazla', 6 / 10).now.slots).toEqual([1, 2]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ size: 3, mistake: 'fazla' }).stages]) {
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

describe('Semafor dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/semafor/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of SEMAFOR_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kurulum!.metin).toMatch(num(lessonP('kurulum').size, 'bağlantı|connection'));
      expect(a.sayan!.metin).toMatch(num(simulate(lessonP('sayan')).ticks.length, 'adım|step'));
      expect(a.ikili!.metin).toMatch(num(simulate(lessonP('ikili')).ticks.length, 'adım|step'));
      expect(a.unutur!.metin).toMatch(num(simulate(lessonP('unutur')).stuck.length, 'iş parçacığı|thread'));
      expect(a.fazla!.metin).toMatch(num(simulate(lessonP('fazla')).maxUsers, 'iş parçacığı|kullanıcı|thread|user'));
      expect(front(text).cozumluSoru.cevap).toContain('S = 0');
    }
  });

  it('sorularda doğru cevap: kuyruk, kilit, kaybolan kaynak, sahip', () => {
    for (const [text, answers] of [
      [tr, ['kuyruğuna', 'Kilide', 'kaybolur', 'kilitleyen']],
      [en, ['queue', 'A lock', 'lost', 'locked']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Semafor deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = semaforLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['ops', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['sizes', 'mistakes', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.scene.end)).toEqual(keysOf(a.controls.cells));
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
          const s = semaforLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(semaforLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    for (const lang of LANGS) {
      const s = semaforLabTexts[lang];
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const [h, b] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
        expect(h).toMatch(num(p.size, 'bağlantı|connection'));
        const want = { tamam: r.ticks.length, takildi: r.stuck.length, sizinti: r.final, asim: r.maxUsers, sisme: r.final }[r.outcome];
        expect(b, key(p)).toMatch(num(want));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = semaforLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Semafor sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [SEMAFOR_WIDE, SEMAFOR_NARROW] as SemaforLayout[])
      for (const lang of LANGS) {
        const s = semaforLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['sem', v.sem],
          ['pool', v.pool],
          ['chart', v.chart],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        const S = v.sem;
        fits(S, [s.sem], fs, 'semafor');
        fits(S, [fill(s.value, { v: 3 })], fs + 3, 'semafor');
        fits(S, [fill(s.queue, { q: [2, 3, 4].map((n) => fill(s.short, { n })).join(', ') }), s.empty], fs - 2, 'semafor');
        if (rowY(v, S, 2) + 8 + 4 > S[3]) problems.push(`${tag} semafor satırları taşar`);
        const P = v.pool;
        fits(P, [fill(s.pool, { k: 3 })], fs, 'havuz');
        const slotW = (P[1] - P[0] - 2 * v.pad - (MAX_SLOTS - 1) * 6) / MAX_SLOTS;
        for (const t of [s.free, fill(s.short, { n: 4 })]) if (textWidth(t, fs - 1) + 6 > slotW) problems.push(`${tag} yuva: ${t}`);
        if (P[3] - v.pad - (rowY(v, P, 0) + 8) < fs + 6) problems.push(`${tag} yuva alçak`);
        const cw = cellW(v);
        for (const op of Object.values(s.ops)) if (textWidth(op, fs - 3) > cw - 3) problems.push(`${tag} çizelge: ${op} sığmaz`);
        if (textWidth(fill(s.short, { n: 4 }), fs - 2) + 2 > v.label) problems.push(`${tag} çizelge satır adı`);
        if ((v.chart[3] - v.chart[2] - 2 * v.pad) / THREADS.length < fs + 2) problems.push(`${tag} çizelge satırı alçak`);
        fits(v.result, [s.start, fill(s.running, { k: 13, n: 13 }), ...Object.values(s.end).map((x) => fill(x, { n: 13, s: 4, w: 3, m: 2, k: 1 }))], fs - 1, 'sonuç');
        if (rowY(v, v.result, 0) + 4 > v.result[3]) problems.push(`${tag} sonuç satırı taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(SEMAFOR_NARROW.height).toBeLessThanOrEqual(290);
  });
});
