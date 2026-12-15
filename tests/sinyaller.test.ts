import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { sinyallerLabTexts } from '../src/i18n/sinyaller-deney.ts';
import { SINYALLER_PARTS } from '../src/components/sahneler/SinyallerSahnesi.tsx';
import {
  ALL_PARAMS,
  AT,
  effective,
  exitStatus,
  experiment,
  FIRST_FILE,
  frameAt,
  innerY,
  LESSON_STAGES,
  lesson,
  NUMBER,
  outcome,
  PID,
  rowY,
  SENDER,
  settledAt,
  setupOk,
  SIGNALS,
  SINYALLER_NARROW,
  SINYALLER_WIDE,
  textWidth,
  visible,
  type Box,
  type Params,
  type SinyallerLayout,
  type Stage,
} from '../src/lib/sinyaller.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const key = (p: Params) => `${p.signal}-${p.disposition}`;
const run = (p: Params): Stage => ({ id: 'x', show: 'olay', p });

describe('Sinyaller benzetimi', () => {
  it('elle hesaplanan sonuçlar: 128 artı numara, SIGKILL yakalanamaz', () => {
    expect(NUMBER).toEqual({ SIGINT: 2, SIGTERM: 15, SIGKILL: 9 });
    expect(ALL_PARAMS.map((p) => [key(p), setupOk(p), outcome(p), exitStatus(p)])).toEqual([
      ['SIGINT-varsayilan', true, 'sonlanir', 130],
      ['SIGINT-isleyici', true, 'isleyici', null],
      ['SIGINT-yoksay', true, 'yoksay', null],
      ['SIGTERM-varsayilan', true, 'sonlanir', 143],
      ['SIGTERM-isleyici', true, 'isleyici', null],
      ['SIGTERM-yoksay', true, 'yoksay', null],
      ['SIGKILL-varsayilan', true, 'sonlanir', 137],
      ['SIGKILL-isleyici', false, 'kill', 137],
      ['SIGKILL-yoksay', false, 'kill', 137],
    ]);
  });

  it('her ayarda sıra: gönderim, bekleme, teslim, eylem; ana döngü yalnız süreç kendi kodundayken ilerler', () => {
    for (const p of ALL_PARAMS) {
      const tag = key(p);
      const e = effective(p);
      let lastFile = FIRST_FILE;
      let lastState = 'calisiyor';
      let ended = false;
      for (let i = 0; i <= 500; i++) {
        const v = visible(run(p), i / 500);
        expect(v.file, tag).toBeGreaterThanOrEqual(lastFile);
        // Süreç işleyicideyken ya da sonlanmışken dosya sayısı değişmez.
        if (v.state !== 'calisiyor' && lastState !== 'calisiyor') expect(v.file, tag).toBe(lastFile);
        lastFile = v.file;
        lastState = v.state;
        if (v.pending) expect([v.sent, v.delivered, e === 'yoksay']).toEqual([true, false, false]);
        if (v.dropped) expect(e).toBe('yoksay');
        if (!v.delivered) expect(v.state).toBe('calisiyor');
        // Sonlanan süreç geri gelmez; işleyici yalnız işleyici kurulmuşsa çalışır.
        if (ended) expect(v.state).toBe('sonlandi');
        if (v.state === 'sonlandi') ended = true;
        if (v.state === 'isleyicide') expect(e).toBe('isleyici');
        if (v.reaped) expect(v.state).toBe('sonlandi');
      }
      const end = visible(run(p), 1);
      expect(end.state, tag).toBe(e === 'varsayilan' ? 'sonlandi' : 'calisiyor');
      expect(end.reaped).toBe(e === 'varsayilan');
      expect(visible(run(p), settledAt(p) / 5).t).toBeCloseTo(settledAt(p), 9);
    }
  });

  it('ders adımları: varsayılan eylem, işleyici, yok sayma ve SIGKILL', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'varsayilan', 'isleyici', 'yoksay', 'kill']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum')).toMatchObject({ sent: false, state: 'calisiyor', file: FIRST_FILE });
    expect(at('varsayilan', 1.5 / 5)).toMatchObject({ pending: true, state: 'calisiyor' });
    expect(at('varsayilan')).toMatchObject({ state: 'sonlandi', reaped: true, file: FIRST_FILE + 2 });
    expect(at('isleyici', 3 / 5)).toMatchObject({ state: 'isleyicide', file: FIRST_FILE + 2 });
    expect(at('isleyici')).toMatchObject({ state: 'calisiyor', file: FIRST_FILE + 3 });
    expect(at('yoksay')).toMatchObject({ state: 'calisiyor', file: FIRST_FILE + 5 });
    expect(at('kill')).toMatchObject({ state: 'sonlandi', reaped: true });
    expect(SENDER.SIGKILL.command).toBe(`kill -9 ${PID}`);
    expect(AT.sent).toBeLessThan(AT.deliver);
    // Yok sayılan sinyal hiç beklemez, gönderildiği anda atılır.
    for (let i = 0; i <= 50; i++) expect(at('yoksay', i / 50).pending).toBe(false);
    expect(at('yoksay', 1.2 / 5)).toMatchObject({ dropped: true, delivered: false });
    // Varsayılan eylemde süreç teslimle birlikte sonlanır.
    expect(at('varsayilan', AT.deliver / 5).state).toBe('sonlandi');
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ signal: 'SIGTERM', disposition: 'isleyici' }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          // Sahnenin kendi zamanı adım içinde geri gitmez.
          const at = visible(fr.stage, fr.q).t;
          expect(at).toBeGreaterThanOrEqual(last - 1e-9);
          last = at;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('Sinyaller dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/09-surecler/sinyaller/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of SINYALLER_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kurulum!.metin).toContain(String(PID));
      expect(a.varsayilan!.metin).toContain(String(exitStatus({ signal: 'SIGINT', disposition: 'varsayilan' })));
      expect(a.yoksay!.metin).toContain(SENDER.SIGTERM.command);
      expect(a.kill!.metin).toContain(SENDER.SIGKILL.command);
      expect(a.kill!.metin).toContain(String(exitStatus({ signal: 'SIGKILL', disposition: 'isleyici' })));
      expect(a.kill!.metin).toContain('EINVAL');
      expect(front(text).cozumluSoru.cevap).toContain('SIGTERM');
      expect(exitStatus({ signal: 'SIGTERM', disposition: 'varsayilan' })).toBe(143);
    }
  });

  it('sorularda doğru cevap: SIGINT, EINVAL, kullanıcı kipine dönüş, 130', () => {
    for (const [text, answers] of [
      [tr, ['SIGINT', 'EINVAL', 'kullanıcı kipine', '130']],
      [en, ['SIGINT', 'EINVAL', 'user mode', '130']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(String(q.secenekler[q.dogru]), `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Sinyaller deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = sinyallerLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['senders', 'head', 'actions', 'states', 'setup', 'end', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(keysOf(b.controls.signals)).toEqual(keysOf(a.controls.signals));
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
          const s = sinyallerLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${key(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(sinyallerLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin seçilen sinyale ve eyleme göre doğru şeyi söyler', () => {
    const s = sinyallerLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [h, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(h).toContain(SENDER[p.signal].command);
      expect(h.includes('EINVAL')).toBe(!setupOk(p));
      const code = exitStatus(p);
      if (code !== null) expect(r).toContain(String(code));
      else expect(r).toContain(p.disposition === 'isleyici' ? 'işleyiciye' : 'atar');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = sinyallerLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Sinyaller sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [SINYALLER_WIDE, SINYALLER_NARROW] as SinyallerLayout[])
      for (const lang of LANGS) {
        const s = sinyallerLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['sender', v.sender],
          ['kernel', v.kernel],
          ['process', v.process],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        // Gönderen: başlık, komut, sinyal ve durum dört satırda.
        const S = v.sender;
        fits(S, Object.values(s.senders), fs, 'gönderen');
        fits(S, SIGNALS.map((x) => `$ ${SENDER[x].command}`), fs - 1, 'gönderen');
        fits(S, [...SIGNALS.map((x) => `${x}, ${NUMBER[x]}`), s.sending, s.sent], fs - 1, 'gönderen');
        if (rowY(v, S, 3) + 4 + 4 > S[3]) problems.push(`${tag} gönderen satırları taşar`);
        // Çekirdek tablosu: başlık, sütun adları ve üç satır; sütunlar birbirine binmez.
        const K = v.kernel;
        fits(K, [fill(s.kernel, { p: PID })], fs, 'çekirdek');
        if (rowY(v, K, 4) + 6 > K[3]) problems.push(`${tag} tablo taşar`);
        const c = v.cols;
        const col0 = Math.max(textWidth(s.head.signal, fs - 1), ...SIGNALS.map((x) => textWidth(`${x} ${NUMBER[x]}`, fs - 2)));
        const col1 = Math.max(textWidth(s.head.pending, fs - 1), textWidth('1', fs - 2));
        const col2 = Math.max(textWidth(s.head.action, fs - 1), ...Object.values(s.actions).map((x) => textWidth(x, fs - 1)));
        if (c[0] + col0 + 6 > c[1]) problems.push(`${tag} 1. sütun 2.ye biner`);
        if (c[1] + col1 + 6 > c[2]) problems.push(`${tag} 2. sütun 3.ye biner`);
        if (c[2] + col2 > inner(K)) problems.push(`${tag} 3. sütun taşar`);
        // Süreç: başlık ve durum aynı satırda; ana döngü ve işleyici kutuları içeride, aralarında ok yeri var.
        const P = v.process;
        const widestState = Math.max(...Object.values(s.states).map((x) => textWidth(x, fs - 1)));
        if (textWidth(fill(s.process, { p: PID }), fs) + 12 + widestState > inner(P)) problems.push(`${tag} süreç başlığı durumla çakışır`);
        for (const [n, b] of [
          ['main', v.main],
          ['handler', v.handler],
        ] as const) {
          if (!inside(b, P) || b[2] < rowY(v, P, 0) + 4) problems.push(`${tag} ${n} kutusu`);
          fits(b, [s.main, s.handler], fs, n);
          fits(b, [fill(s.file, { n: 42 }), fill(s.stopped, { n: 42 }), s.handlerOn, s.handlerOff, s.ignored], fs - 1, n);
          if (innerY(v, b, 1) + 4 > b[3]) problems.push(`${tag} ${n} satırları taşar`);
        }
        if (v.handler[0] - v.main[1] < 16) problems.push(`${tag} ok yeri dar`);
        // Sonuç: sigaction satırı ve en uzun sonuç satırı.
        fits(v.result, SIGNALS.map((x) => fill(s.setup.varsayilan, { s: x })), fs - 1, 'sonuç');
        fits(v.result, SIGNALS.flatMap((x) => [fill(s.setup.ok, { s: x }), fill(s.setup.red, { s: x })]), fs - 2, 'sonuç');
        fits(v.result, [s.start, s.wait, ...Object.values(s.end).map((x) => fill(x, { c: 143, n: 15 }))], fs - 1, 'sonuç');
        if (rowY(v, v.result, 1) + 4 > v.result[3]) problems.push(`${tag} sonuç satırları taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(SINYALLER_NARROW.height).toBeLessThanOrEqual(290);
  });
});
