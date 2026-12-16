import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { forkExecLabTexts } from '../src/i18n/forkexec-deney.ts';
import { FORK_PARTS, legendWidth } from '../src/components/sahneler/ForkExecSahnesi.tsx';
import {
  ALL_PARAMS,
  AT,
  CHILD,
  EXIT_CODE,
  copiedPages,
  experiment,
  FORK_NARROW,
  FORK_WIDE,
  frameAt,
  LESSON_STAGES,
  lesson,
  PAGES,
  pageBox,
  pagePart,
  pageProgram,
  PARENT,
  rowY,
  textWidth,
  visible,
  zombieStays,
  type Box,
  type ForkLayout,
  type Stage,
} from '../src/lib/forkexec.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Stage['p']): Stage => ({ id: 'x', show: 'olay', p, from: 0, to: 5 });

describe('fork ve exec benzetimi', () => {
  it('sayılar: çocuğun kimliği, kopyalanan sayfa, zombi', () => {
    expect([CHILD.pid, CHILD.ppid, PARENT.pid]).toEqual([101, 100, 100]);
    expect(ALL_PARAMS.map((p) => [copiedPages(p), zombieStays(p)])).toEqual([
      [1, false],
      [1, true],
      [2, false],
      [2, true],
    ]);
  });

  it('her ayarda sıra: fork, exec ya da yazma, bekleme, çıkış, toplama; sayfaların sahibi tutarlı', () => {
    for (const p of ALL_PARAMS) {
      const st = full(p);
      const tag = JSON.stringify(p);
      let seenZombie = false;
      let maxCopies = 0;
      for (let i = 0; i <= 500; i++) {
        const v = visible(st, i / 500);
        const owned = Object.entries(v.owners);
        // fork'tan önce yalnız kabuğun sayfaları vardır ve ebeveynindir.
        if (!v.forked) expect(owned, tag).toEqual([['bash-kod', 'ebeveyn'], ['bash-veri', 'ebeveyn'], ['bash-yigin', 'ebeveyn']]);
        // Çocuk çıktıktan sonra onun sayfası kalmaz, ortak sayfa da kalmaz.
        if (v.exited) expect(owned.filter(([, o]) => o !== 'ebeveyn'), tag).toEqual([]);
        // exec'ten sonra kabuğun sayfaları çocukla paylaşılmaz; çocuğun sayfaları ls'indir.
        if (v.childProgram === 'ls') {
          for (const [pg, o] of owned) if (pageProgram(pg as (typeof PAGES)[number]) === 'bash') expect(o).toBe('ebeveyn');
          expect(p.exec).toBe('var');
        }
        // Kopya veri sayfası yalnız exec olmadan, çocuk yaşarken vardır.
        if (v.owners['kopya-veri']) expect([p.exec, v.child]).toEqual(['yok', 'calisiyor']);
        // Yığının kopyası yalnız çocuk yaşarken ve exec'ten önce vardır.
        if (v.owners['kopya-yigin']) expect([v.child, v.childProgram]).toEqual(['calisiyor', 'bash']);
        maxCopies = Math.max(maxCopies, owned.filter(([pg]) => pageProgram(pg as (typeof PAGES)[number]) === 'kopya').length);
        if (v.child === 'zombi') seenZombie = true;
        if (v.reaped) expect([v.child, p.wait, v.waitResult]).toEqual(['yok', 'var', CHILD.pid]);
        if (v.parent === 'bekliyor') expect(p.wait).toBe('var');
      }
      expect(seenZombie, tag).toBe(true);
      // Sahnede aynı anda görülen kopya sayfa sayısı benzetimin söylediğiyle aynı.
      expect(maxCopies, tag).toBe(copiedPages(p));
      const end = visible(st, 1);
      expect(end.child, tag).toBe(p.wait === 'var' ? 'yok' : 'zombi');
      expect(end.parent).toBe('calisiyor');
    }
  });

  it('ders adımları: fork, exec, wait, exit ve toplama sırayla görünür', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'fork', 'exec', 'bekle', 'cikis', 'topla', 'zombi', 'kopya']);
    const at = (id: string, q = 1) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('kurulum')).toMatchObject({ forked: false, child: 'yok' });
    expect(at('fork')).toMatchObject({ forked: true, child: 'calisiyor', childProgram: 'bash', owners: { 'bash-kod': 'ortak' } });
    expect(at('exec')).toMatchObject({ childProgram: 'ls', owners: { 'bash-kod': 'ebeveyn', 'ls-kod': 'cocuk' } });
    expect(at('bekle')).toMatchObject({ parent: 'bekliyor', child: 'calisiyor' });
    expect(at('cikis')).toMatchObject({ parent: 'calisiyor', child: 'zombi', reaped: false });
    expect(at('topla')).toMatchObject({ child: 'yok', reaped: true, waitResult: CHILD.pid });
    expect(at('zombi')).toMatchObject({ child: 'zombi', reaped: false });
    expect(at('kopya', (AT.exec + 0.2) / 5)).toMatchObject({ owners: { 'kopya-veri': 'cocuk', 'kopya-yigin': 'cocuk', 'bash-veri': 'ebeveyn', 'bash-kod': 'ortak' } });
    // fork adımının sonunda yığın kopyalanmıştır, kod ve veri ortaktır.
    expect(at('fork').owners).toMatchObject({ 'kopya-yigin': 'cocuk', 'bash-yigin': 'ebeveyn', 'bash-veri': 'ortak' });
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ exec: 'yok', wait: 'yok' }).stages]) {
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.step).toBe(step);
          // Sahnenin kendi zamanı adım içinde geri gitmez.
          const at = visible(fr.stage, fr.q).pos;
          expect(at).toBeGreaterThanOrEqual(last - 1e-9);
          last = at;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
    }
  });
});

describe('fork ve exec dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/09-surecler/fork-exec/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır, yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of FORK_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki kimlikler ve dönüş değerleri benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.kurulum!.metin).toContain(String(PARENT.pid));
      expect(a.fork!.metin).toContain(String(CHILD.pid));
      expect(a.fork!.metin).toContain(' 0');
      expect(a.exec!.metin).toContain(String(CHILD.pid));
      expect(a.topla!.metin).toContain(String(CHILD.pid));
      expect(front(text).cozumluSoru.cevap).toMatch(/^3 .*2000/);
    }
  });

  it('sorularda doğru cevap: 0, PID, çıkış kodu alınmamış süreç, yazınca', () => {
    for (const [text, answers] of [
      [tr, ['0', 'PID', 'henüz alınmamış', 'yazmaya çalışınca']],
      [en, ['0', 'PID of the process', 'not collected yet', 'tries to write']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('fork ve exec deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = forkExecLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['states', 'owners', 'programs', 'parts', 'exited', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['execs', 'waits', 'ends'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = forkExecLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(forkExecLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('sahnenin sonuç yazıları çocuğun kimliğini ve çıkış kodunu benzetimden alır', () => {
    for (const lang of LANGS) {
      const s = forkExecLabTexts[lang].scene;
      for (const t of [s.reaped, s.zombie]) expect(t).toContain('{c}');
      for (const t of Object.values(s.exited)) expect(t).toContain('{e}');
      expect([s.reaped, s.zombie, ...Object.values(s.exited)].join(' ')).not.toMatch(/\d/);
    }
    expect([CHILD.pid, EXIT_CODE]).toEqual([101, 0]);
  });

  it('metin seçilen ayara göre doğru şeyi söyler', () => {
    const s = forkExecLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(r).toContain(`ebeveyne ${CHILD.pid}, çocuğa 0`);
      expect(r).toContain(p.exec === 'var' ? 'exec ile ls' : 'yalnız o sayfanın da bir kopyası');
      expect(r).toContain(p.wait === 'var' ? `wait ${CHILD.pid} döndürür` : 'zombi olarak kalır');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = forkExecLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('fork ve exec sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı yerine sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
    for (const v of [FORK_WIDE, FORK_NARROW] as ForkLayout[])
      for (const lang of LANGS) {
        const s = forkExecLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['parent', v.parent],
          ['child', v.child],
          ['memory', v.memory],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        for (const b of [v.parent, v.child]) {
          fits(b, [`${s.parent}: bash`, `${s.child}: bash`, s.none, s.removed], fs, 'kart');
          fits(b, [fill(s.ids, { p: CHILD.pid, pp: CHILD.ppid }), s.command, s.execd, fill(s.forkRet, { r: CHILD.pid }), fill(s.waitRet, { r: CHILD.pid, e: 0 })], fs - 1, 'kart');
          fits(b, Object.values(s.states).map((x) => fill(s.state, { s: x })), fs - 1, 'kart');
          if (rowY(v, b, 3) + 5 > b[3]) problems.push(`${tag} kartın satırları taşar`);
        }
        // Bellek: başlık ve renk açıklaması aynı satırda; sayfalar panelde, birbirine binmiyor, yazıları sığıyor.
        const M = v.memory;
        if (M[0] + v.pad + textWidth(s.memory, fs) + 12 > M[1] - v.pad - legendWidth(s, fs)) problems.push(`${tag} bellek başlığı açıklamaya biner`);
        for (const [k, pg] of PAGES.entries()) {
          const b = pageBox(v, k);
          if (b[0] < M[0] || b[1] > M[1] || b[2] < rowY(v, M, 0) + 4 || b[3] > M[3]) problems.push(`${tag} ${pg} panelin dışında`);
          if (k > 0 && b[0] < pageBox(v, k - 1)[1]) problems.push(`${tag} ${pg} öncekine biner`);
          for (const t of [s.programs[pageProgram(pg)], s.parts[pagePart(pg)]]) if (textWidth(t, fs - 1) + 6 > b[1] - b[0]) problems.push(`${tag} ${pg}: ${t} sığmaz`);
          if ((b[3] - b[2]) * 0.42 + fs + 2 + 4 > b[3] - b[2]) problems.push(`${tag} ${pg} yazıları taşar`);
        }
        fits(v.result, [s.start, s.running, ...Object.values(s.exited).map((x) => fill(x, { e: 0 })), fill(s.reaped, { c: CHILD.pid }), fill(s.zombie, { c: CHILD.pid })], fs - 1, 'sonuç');
        if (rowY(v, v.result, 1) + 4 > v.result[3]) problems.push(`${tag} sonuç satırları taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(FORK_NARROW.height).toBeLessThanOrEqual(290);
  });
});
