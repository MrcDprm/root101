import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { kapsamLabTexts } from '../src/i18n/kapsam-deney.ts';
import { checkOf, KAPSAM_PARTS } from '../src/components/sahneler/KapsamSahnesi.tsx';
import {
  ACTIONS,
  ADDRESS,
  ALL_PARAMS,
  ALLOWED,
  CHECKS,
  DOC_ROWS,
  experiment,
  frameAt,
  IN_SCOPE,
  KAPSAM_NARROW,
  KAPSAM_WIDE,
  LESSON_STAGES,
  lesson,
  outcome,
  rowY,
  sectionOf,
  TARGETS,
  textWidth,
  TIMES,
  visible,
  WINDOW,
  type Box,
  type KapsamLayout,
  type Params,
  type Stage,
} from '../src/lib/kapsam.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'denetim', p });

describe('Kapsam denetimi', () => {
  it('elle: dört örnek ve ilk hayırda durma', () => {
    expect(outcome({ target: 'web', action: 'tarama', time: 'mesai' })).toEqual({ verdict: 'izinli', failAt: null, answers: [true, true, true, true] });
    // Kapsam dışı hedefte eylem ve saat hiç denetlenmez; gece olsa da karar kapsam dışıdır.
    expect(outcome({ target: 'odeme', action: 'tarama', time: 'gece' })).toEqual({ verdict: 'kapsam-disi', failAt: 1, answers: [true, false, null, null] });
    expect(outcome({ target: 'web', action: 'dos', time: 'gece' })).toEqual({ verdict: 'yasak', failAt: 2, answers: [true, true, false, null] });
    expect(outcome({ target: 'vpn', action: 'parola', time: 'gece' })).toEqual({ verdict: 'saat-disi', failAt: 3, answers: [true, true, true, false] });
  });

  it('kural: izinli yalnız dört koşul birden sağlanınca; karar ilk sağlanmayan koşuldan gelir', () => {
    const seen = new Set<string>();
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const ok = [true, IN_SCOPE.includes(p.target), ALLOWED.includes(p.action), WINDOW[p.time]];
      expect(o.verdict === 'izinli').toBe(ok.every(Boolean));
      expect(o.failAt).toBe(ok.indexOf(false) < 0 ? null : ok.indexOf(false));
      o.answers.forEach((a, k) => expect(a).toBe(o.failAt !== null && k > o.failAt ? null : ok[k]));
      seen.add(o.verdict);
    }
    expect(seen.size).toBe(4);
    expect(ALL_PARAMS).toHaveLength(TARGETS.length * ACTIONS.length * TIMES.length);
    // Adresler belgeleme bloklarındandır: 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24.
    for (const a of Object.values(ADDRESS)) expect(a).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/);
  });

  it('denetimler sırayla bakılır; kalınandan sonrakiler atlanır; karar en sonda', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const n = o.failAt === null ? 4 : o.failAt + 1;
      let lastDone = -1;
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        // Aynı anda en çok bir denetime bakılır ve o denetimin bölümü vurgulanır.
        const looking = v.states.flatMap((s, k) => (s === 'bakiliyor' ? [k] : []));
        expect(looking.length).toBeLessThanOrEqual(1);
        expect(v.section).toBe(looking.length ? sectionOf(CHECKS[looking[0]!]!, p) : null);
        const done = v.states.filter((s) => s === 'gecti' || s === 'kaldi').length;
        expect(done).toBeGreaterThanOrEqual(lastDone);
        lastDone = done;
        v.states.forEach((s, k) => {
          if (s === 'gecti') expect(o.answers[k]).toBe(true);
          if (s === 'kaldi') expect(k).toBe(o.failAt);
          if (s === 'atlandi') expect(k).toBeGreaterThan(o.failAt!);
          // Önceki denetim bitmeden sonrakine bakılmaz.
          if (s !== 'bekliyor' && s !== 'atlandi' && k > 0) expect(['gecti']).toContain(v.states[k - 1]);
        });
        if (v.verdict) expect(done).toBe(n);
      }
      const end = visible(full(p), 1);
      expect(end.verdict).toBe(o.verdict);
      expect(end.states.filter((s) => s === 'atlandi')).toHaveLength(4 - n);
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.verdict, bos.section, bos.states.every((s) => s === 'bekliyor')]).toEqual([null, null, true]);
  });

  it('sahnede her denetim kendi belge satırını kalınlaştırır; imza birinci denetimdir', () => {
    for (const p of ALL_PARAMS) {
      const stage = full(p);
      const rows = DOC_ROWS.filter((r) => r.kind === 'deger').map((r) => checkOf(r.key, stage));
      // Her denetimin belgede tam bir satırı vardır.
      CHECKS.forEach((_, k) => expect(rows.filter((x) => x === k), `${JSON.stringify(p)} ${k}`).toHaveLength(1));
    }
    expect(checkOf('imza', full(ALL_PARAMS[0]!))).toBe(0);
  });

  it('ders adımları dört kararın her birini bir kez gösterir', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'izinli', 'kapsam-disi', 'yasak', 'saat-disi']);
    for (const s of LESSON_STAGES.slice(1)) expect(outcome(s.p).verdict).toBe(s.id);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ target: 'odeme', action: 'dos', time: 'gece' }).stages]) {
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

describe('Kapsam dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/21-sizma-testi-kesif/kapsam-izin/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of KAPSAM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinleri benzetimin kaldığı denetimi söyler', () => {
    const ordinal = { tr: ['', 'İkinci', 'Üçüncü', 'Dördüncü'], en: ['', 'second', 'third', 'fourth'] };
    for (const [lang, text] of [['tr', tr], ['en', en]] as const) {
      const steps = front(text).adimlar;
      for (const s of LESSON_STAGES.slice(2)) expect(steps[s.id]!.metin).toContain(ordinal[lang][outcome(s.p).failAt!]!);
    }
    expect(tr).toContain(ADDRESS.odeme);
    expect(en).toContain(ADDRESS.odeme);
  });

  it('sorularda doğru cevap: sahiplik, yasak eylem, yazılı izin, saat', () => {
    for (const [text, answers] of [
      [tr, ['sahibi olmadığı', 'yasak olduğu', 'yazılı ve imzalı', 'Test saati dışında']],
      [en, ['does not own', 'forbidden in the document', 'written and signed', 'Outside test hours']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Kapsam deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = kapsamLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['doc', 'values', 'rows', 'targets', 'actions', 'clock', 'questions', 'marks', 'todo', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['targets', 'actions', 'times', 'verdicts'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.scene.values)).toEqual([...new Set(DOC_ROWS.filter((r) => r.kind === 'deger').map((r) => r.key))].sort());
    // Belgedeki adresler benzetimdekilerle aynıdır.
    for (const lang of LANGS) for (const t of TARGETS) expect(kapsamLabTexts[lang].scene.values[t]).toContain(ADDRESS[t]);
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
          const s = kapsamLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(kapsamLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin kararını söyler', () => {
    const s = kapsamLabTexts.tr;
    const word = { izinli: 'başlar', 'kapsam-disi': 'yazılı izni gerekir', yasak: 'yasaktır', 'saat-disi': 'test saatlerinin dışındadır' };
    for (const p of ALL_PARAMS) {
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      expect(r).toContain(word[outcome(p).verdict]);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = kapsamLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Kapsam sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [KAPSAM_WIDE, KAPSAM_NARROW] as KapsamLayout[])
      for (const lang of LANGS) {
        const s = kapsamLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['doc', v.doc],
          ['request', v.request],
          ['checks', v.checks],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Belge: her satır sığar ve son satır kutunun içindedir.
        DOC_ROWS.forEach((r) => {
          const text = r.kind === 'deger' ? (s.values as Record<string, string>)[r.key]! : s.doc[r.key as keyof typeof s.doc];
          const f = r.kind === 'baslik' ? fs : r.kind === 'bolum' ? fs - 2 : fs - 1;
          if (textWidth(text, f) > inner(v.doc)) problems.push(`${tag} ${text} sığmaz`);
        });
        if (rowY(v, v.doc, DOC_ROWS.length - 1) + 5 > v.doc[3]) problems.push(`${tag} belge taşar`);
        // İstek: başlık ve üç satır.
        const reqRows = [
          ...Object.values(s.targets).map((x) => s.rows.target.replace('{x}', x)),
          ...Object.values(s.actions).map((x) => s.rows.action.replace('{x}', x)),
          ...Object.values(s.clock).map((x) => s.rows.time.replace('{x}', x)),
        ];
        if (textWidth(s.request, fs) > inner(v.request)) problems.push(`${tag} ${s.request} sığmaz`);
        for (const t of reqRows) if (textWidth(t, fs - 1) > inner(v.request)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.request, 3) + 4 > v.request[3]) problems.push(`${tag} istek taşar`);
        // Denetimler: soru ile en uzun cevap yan yana sığar.
        const mark = Math.max(...Object.values(s.marks).map((m) => textWidth(m, fs - 1)));
        for (const q of Object.values(s.questions)) if (textWidth(q, fs - 1) + mark + 8 > inner(v.checks)) problems.push(`${tag} ${q} cevapla çakışır`);
        if (rowY(v, v.checks, 4) + 4 > v.checks[3]) problems.push(`${tag} denetimler taşar`);
        // Karar: büyük satır ve yapılacak iş.
        for (const t of [s.go, s.stop]) if (textWidth(t, fs + 3) > inner(v.result)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of [...Object.values(s.todo), s.waiting, s.result]) if (textWidth(t, fs - 1) > inner(v.result)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.result, 2) + 2 + 4 > v.result[3]) problems.push(`${tag} karar taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(KAPSAM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
