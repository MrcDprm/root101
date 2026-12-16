import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { monitorLabTexts } from '../src/i18n/monitor-deney.ts';
import { MONITOR_PARTS } from '../src/components/sahneler/MonitorSahnesi.tsx';
import {
  ALL_PARAMS,
  CONSUMERS,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  LOG_LINES,
  MONITOR_NARROW,
  MONITOR_WIDE,
  outcomeOf,
  rowY,
  simulate,
  textWidth,
  visible,
  type Box,
  type MonitorLayout,
  type Params,
  type Stage,
} from '../src/lib/monitor.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
// Sayı metinde tek başına geçmeli: P2 ya da İP1 gibi adlardaki rakam sayılmaz. Birim verilirse sayının hemen önünde ya
// da arkasında durmalı, örneğin 8 adımda, at step 8 ya da wasted wakeups: 1.
const num = (n: number, unit = '') =>
  new RegExp(unit ? `(?<![\\p{L}\\p{N}])${n}\\.? (${unit})|(${unit})\\p{L}*:? ${n}(?!\\p{N})` : `(?<![\\p{L}\\p{N}])${n}(?!\\p{N})`, 'iu');
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.check}-${p.notify}-${p.newcomer}`;
const lessonP = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
const trace = (p: Params) => simulate(p).events.map((e) => `${e.who}:${e.act}`).join(' ');

describe('Monitör benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(ALL_PARAMS.map((p) => [key(p), outcomeOf(simulate(p)), simulate(p).taker, simulate(p).failed, simulate(p).wasted, simulate(p).events.length])).toEqual([
      ['if-signal-yok', 'dogru', 0, null, 0, 11],
      ['if-broadcast-yok', 'hata', 0, 1, 0, 13],
      ['if-signal-var', 'hata', 2, 0, 0, 15],
      ['if-broadcast-var', 'hata', 2, 0, 0, 15],
      ['while-signal-yok', 'dogru', 0, null, 0, 12],
      ['while-broadcast-yok', 'bosa', 0, null, 1, 14],
      ['while-signal-var', 'bosa', 2, null, 1, 15],
      ['while-broadcast-var', 'bosa', 2, null, 2, 17],
    ]);
    expect(trace({ check: 'while', notify: 'signal', newcomer: 'var' })).toBe(
      '0:kilit 0:bekle 1:kilit 1:bekle U:kilit 2:sira U:ekle U:sinyal U:ac 2:kilit 2:bak 2:al 2:ac 0:uyan 0:bekle',
    );
    expect(trace({ check: 'if', notify: 'signal', newcomer: 'var' })).toBe(
      '0:kilit 0:bekle 1:kilit 1:bekle U:kilit 2:sira U:ekle U:sinyal U:ac 2:kilit 2:bak 2:al 2:ac 0:uyan 0:hata',
    );
  });

  it('her ayarda kurallar: kilit tek sahipte, sahibi ne kuyrukta ne koşulda, while hiç hata vermez', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const r = simulate(p);
      for (const e of r.events) {
        const s = e.after;
        expect(s.jobs, tag).toBeGreaterThanOrEqual(0);
        if (s.owner !== null) {
          expect(s.entry, tag).not.toContain(s.owner);
          if (typeof s.owner === 'number') expect(s.waiting, tag).not.toContain(s.owner);
        }
        for (const t of s.waiting) expect(s.entry, tag).not.toContain(t);
        // Çalışan tüketici kilidi tutandır; aynı anda iki çalışan olmaz.
        const running = CONSUMERS.filter((t) => s.consumers[t] === 'calisiyor');
        expect(running.length, tag).toBeLessThanOrEqual(1);
        if (running.length === 1) expect(s.owner, tag).toBe(running[0]);
        // Olayı yapan, olaydan sonra kilidi tutar ya da onu az önce bıraktı.
        if (!['sira', 'ac', 'bekle', 'hata'].includes(e.act)) expect(s.owner, `${tag} ${e.act}`).toBe(e.who);
      }
      if (p.check === 'while') expect(r.ok, tag).toBe(true);
      // Hem işi alan hem de hata veren varsa ikisi farklıdır: hata, başkası işi aldıktan sonra olur.
      if (!r.ok) expect(r.failed, tag).not.toBe(r.taker);
      if (p.notify === 'signal') expect(r.events.filter((e) => e.act === 'sinyal')[0]!.woken, tag).toEqual([0]);
      else expect(r.events.filter((e) => e.act === 'yayin')[0]!.woken, tag).toEqual([0, 1]);
      // Boşa uyanış yalnız while ile olur ve her biri yeniden uykuya döner.
      expect(r.events.filter((e) => e.act === 'uyan').length, tag).toBeGreaterThanOrEqual(r.wasted);
      expect(r.taker, tag).not.toBeNull();
    }
  });

  it('ders adımları: bekleme, if ile hata, while ile yeniden uyku, broadcast', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'bekle', 'if', 'while', 'broadcast']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum')).toMatchObject({ k: 0, now: { owner: null, jobs: 0, waiting: [] } });
    expect(at('bekle', 4 / 12).now).toMatchObject({ owner: null, waiting: [0, 1] });
    expect(at('bekle').run.taker).toBe(0);
    expect(at('if')).toMatchObject({ done: true, run: { ok: false, failed: 0, taker: 2 } });
    expect(at('while').now).toMatchObject({ jobs: 0, waiting: [1, 0] });
    expect(at('broadcast').now.waiting).toEqual([0, 1]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ check: 'if', notify: 'broadcast', newcomer: 'yok' }).stages]) {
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

describe('Monitör dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/10-senkronizasyon/monitor/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of MONITOR_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki iş parçacıkları ve sayılar benzetimden gelir', () => {
    for (const [text, short] of [
      [tr, 'İP'],
      [en, 'T'],
    ] as const) {
      const a = front(text).adimlar;
      expect(a.bekle!.metin).toContain(`${short}${simulate(lessonP('bekle')).taker! + 1}`);
      expect(a.if!.metin).toContain(`${short}${simulate(lessonP('if')).taker! + 1}`);
      expect(a.if!.metin).toContain(`${short}${simulate(lessonP('if')).failed! + 1}`);
      expect(a.while!.metin).toMatch(num(simulate(lessonP('while')).wasted, 'uyanış|wakeup'));
      expect(a.broadcast!.metin).toMatch(num(simulate(lessonP('broadcast')).wasted, 'uyanış|wakeup'));
    }
  });

  it('sorularda doğru cevap: bırak ve uyu, koşul bozulur, hepsi, kaybolur', () => {
    for (const [text, answers] of [
      [tr, ['bölünmez', 'yeniden bozulmuş', 'hepsini', 'kaybolur']],
      [en, ['indivisible', 'broken again', 'all of them', 'lost']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Monitör deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = monitorLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['events', 'end', 'foot', 'code'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['checks', 'notifies', 'newcomers', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = monitorLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(monitorLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    for (const lang of LANGS) {
      const s = monitorLabTexts[lang];
      const short = lang === 'tr' ? 'İP' : 'T';
      for (const p of ALL_PARAMS) {
        const r = simulate(p);
        const b = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
        if (r.ok) expect(b, key(p)).toContain(`${short}${r.taker! + 1}`);
        else expect(b, key(p)).toContain(`${short}${r.failed! + 1}`);
        if (r.wasted > 0) expect(b, key(p)).toMatch(num(r.wasted, 'uyanış|wakeup'));
      }
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = monitorLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Monitör sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [MONITOR_WIDE, MONITOR_NARROW] as MonitorLayout[])
      for (const lang of LANGS) {
        const s = monitorLabTexts[lang].scene;
        const and = monitorLabTexts[lang].and;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['consumer', v.consumer],
          ['producer', v.producer],
          ['monitor', v.monitor],
          ['log', v.log],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (w: number, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > w) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        const c = s.code;
        fits(inner(v.consumer), [s.consumer], fs, 'tüketici');
        fits(inner(v.consumer) - CONSUMERS.length * v.mark - 4, [c.lock, ...Object.values(c.check), c.wait, c.take, c.unlock], fs - 1, 'tüketici kodu');
        if (rowY(v, v.consumer, 5) + 4 > v.consumer[3]) problems.push(`${tag} tüketici satırları taşar`);
        fits(inner(v.producer), [s.producer], fs, 'üretici');
        fits(inner(v.producer) - v.mark, [c.lock, c.put, ...Object.values(c.notify), c.unlock], fs - 1, 'üretici kodu');
        if (rowY(v, v.producer, 4) + 4 > v.producer[3]) problems.push(`${tag} üretici satırları taşar`);
        const name = (n: number) => fill(s.short, { n });
        const col = (v.monitor[1] - v.monitor[0]) / 2 - v.pad - 6;
        fits(col, [fill(s.owner, { a: s.producerName }), s.free, fill(s.jobs, { j: 1 }), s.noJobs, fill(s.cond, { l: [1, 2].map(name).join(', ') }), s.condEmpty, fill(s.entry, { l: [3, 1, 2].map(name).join(', ') }), s.entryEmpty], fs - 1, 'monitör');
        if (rowY(v, v.monitor, 1) + 4 > v.monitor[3]) problems.push(`${tag} monitör satırları taşar`);
        const events = Object.values(s.events).flatMap((e) => [fill(e, { a: s.producerName, w: `${name(1)} ${and} ${name(2)}` }), fill(e, { a: name(3), w: name(1) })]);
        const ends = Object.values(s.end).map((e) => fill(e, { t: name(3), w: 2, e: name(1) }));
        fits(inner(v.log), [...events, ...ends, s.start, fill(s.running, { k: 17, n: 17 })], fs - 1, 'günlük');
        if (rowY(v, v.log, LOG_LINES) + 4 > v.log[3]) problems.push(`${tag} günlük satırları taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(MONITOR_NARROW.height).toBeLessThanOrEqual(290);
  });
});
