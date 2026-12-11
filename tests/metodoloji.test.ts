import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { metodolojiLabTexts } from '../src/i18n/metodoloji-deney.ts';
import { METODOLOJI_PARTS } from '../src/components/sahneler/MetodolojiSahnesi.tsx';
import {
  ALL_PARAMS,
  BASE_SEVERITY,
  experiment,
  FINDINGS,
  FOUND_IN,
  frameAt,
  LESSON_STAGES,
  lesson,
  METODOLOJI_NARROW,
  METODOLOJI_WIDE,
  outcome,
  PHASES,
  phaseY,
  rowY,
  SEVERITIES,
  testY,
  textWidth,
  visible,
  WSTG,
  type Box,
  type MetodolojiLayout,
  type Params,
  type Stage,
} from '../src/lib/metodoloji.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'test', p });
const missed = (p: Params) => FINDINGS.filter((x) => outcome(p).final[x] === 'kacti');

describe('Metodoloji benzetimi', () => {
  it('elle: atlanan aşama ve liste hangi bulguyu kaçırır', () => {
    expect(outcome({ skip: 'yok', checklist: 'wstg' })).toMatchObject({ started: true, reported: 5, worst: 'kritik' });
    expect(missed({ skip: 'yok', checklist: 'serbest' })).toEqual(['kilit', 'cerez']);
    expect(missed({ skip: 'bilgi', checklist: 'wstg' })).toEqual(['sunucu', 'kilit', 'idor', 'sql']);
    expect(outcome({ skip: 'bilgi', checklist: 'wstg' })).toMatchObject({ reported: 1, worst: 'dusuk' });
    // Liste de yoksa çerez de kaçar; rapor boş kalır.
    expect(outcome({ skip: 'bilgi', checklist: 'serbest' })).toMatchObject({ reported: 0, worst: null });
    expect(missed({ skip: 'tehdit', checklist: 'serbest' })).toEqual(['kilit', 'cerez', 'idor']);
    expect(outcome({ skip: 'tehdit', checklist: 'serbest' })).toMatchObject({ reported: 2, worst: 'kritik' });
    expect(outcome({ skip: 'sonrasi', checklist: 'wstg' })).toMatchObject({ reported: 5, worst: 'yuksek' });
    expect(outcome({ skip: 'rapor', checklist: 'wstg' })).toMatchObject({ reported: 0, worst: null });
    expect(Object.values(outcome({ skip: 'rapor', checklist: 'wstg' }).final)).toEqual(Array(5).fill('raporsuz'));
    expect(Object.values(outcome({ skip: 'on-gorusme', checklist: 'wstg' }).final)).toEqual(Array(5).fill('yapilmadi'));
  });

  it('kural: kaçan her bulgunun bir nedeni var; rapor yalnız bulunanları ve raporlama yapılınca taşır', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      for (const x of FINDINGS) {
        expect(o.found[x]).toBe(o.started && o.reason[x] === null);
        if (o.final[x] === 'kacti') expect(o.reason[x]).not.toBeNull();
        expect(o.final[x] === 'raporda').toBe(o.found[x] && p.skip !== 'rapor');
        // Ağırlık yalnız SQL injection'da ve yalnız sömürü sonrası yapılınca değişir.
        expect(o.severity[x]).toBe(x === 'sql' && p.skip !== 'sonrasi' ? 'kritik' : BASE_SEVERITY[x]);
      }
      // Bir aşamayı atlamak ya da listeyi bırakmak hiçbir zaman fazladan bulgu getirmez.
      const best = outcome({ skip: 'yok', checklist: 'wstg' });
      expect(o.reported).toBeLessThanOrEqual(best.reported);
      if (o.worst) expect(SEVERITIES.indexOf(o.worst)).toBeLessThanOrEqual(SEVERITIES.indexOf(best.worst!));
    }
    expect(new Set(Object.values(WSTG)).size).toBe(FINDINGS.length);
  });

  it('aşamalar sırayla ilerler; bulgu kendi aşamasında belirir; rapor test bitince', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const order = ['bulundu', 'kanitlandi', 'raporda'];
      const last: Record<string, number> = {};
      for (let i = 0; i <= 700; i++) {
        const q = i / 700;
        const v = visible(full(p), q);
        expect(v.phases.filter((s) => s === 'suruyor').length).toBeLessThanOrEqual(1);
        v.phases.forEach((s, k) => {
          if (s === 'atlandi') expect(PHASES[k]).toBe(p.skip);
          if (s === 'durdu') expect(o.started).toBe(false);
          if (s === 'bitti' || s === 'atlandi') v.phases.slice(0, k).forEach((t) => expect(['bitti', 'atlandi']).toContain(t));
        });
        for (const x of FINDINGS) {
          const s = v.status[x];
          if (s && o.started) expect(v.pos).toBeGreaterThanOrEqual(PHASES.indexOf(FOUND_IN[x]) + 0.5);
          if (s && order.includes(s)) {
            expect(order.indexOf(s)).toBeGreaterThanOrEqual(last[x] ?? 0);
            last[x] = order.indexOf(s);
          }
          if (s === 'kacti') expect(o.found[x]).toBe(false);
        }
        expect(v.report).toBe(q >= 1 && o.started);
      }
      const end = visible(full(p), 1);
      for (const x of FINDINGS) expect(end.status[x]).toBe(o.final[x]);
      if (o.found.sql) expect(end.severity.sql).toBe(o.severity.sql);
    }
    // SQL injection sömürü sonrasından önce Yüksek görünür.
    const mid = visible(full({ skip: 'yok', checklist: 'wstg' }), 5.2 / 7);
    expect(mid.severity.sql).toBe('yuksek');
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.report, bos.phases.every((s) => s === 'bekliyor'), Object.values(bos.status).every((s) => s === null)]).toEqual([false, true, true]);
  });

  it('ders adımları: tam, liste yok, bilgi toplama ve sömürü sonrası atlanır', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'tam', 'serbest', 'bilgi', 'sonrasi']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).reported)).toEqual([5, 3, 1, 5]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ skip: 'tehdit', checklist: 'serbest' }).stages]) {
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

describe('Metodoloji dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/21-sizma-testi-kesif/metodolojiler/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of METODOLOJI_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki bulgu sayıları ve ağırlıklar benzetimden gelir', () => {
    const sev = { tr: metodolojiLabTexts.tr.scene.severities, en: metodolojiLabTexts.en.scene.severities };
    for (const [lang, text, word] of [
      ['tr', tr, (n: number) => `${n} bulgu`],
      ['en', en, (n: number) => (n === 1 ? '1 finding' : `${n} findings`)],
    ] as const) {
      const steps = front(text).adimlar;
      for (const s of LESSON_STAGES.slice(1)) {
        const o = outcome(s.p);
        expect(steps[s.id]!.metin, s.id).toContain(word(o.reported));
      }
      expect(steps.tam!.metin).toContain(sev[lang].kritik);
      expect(steps.bilgi!.metin).toContain(sev[lang][outcome(LESSON_STAGES[3]!.p).worst!]);
      expect(steps.sonrasi!.metin).toContain(sev[lang].yuksek);
    }
    // Çözümlü soru: tehdit modelleme atlanır ve liste yoktur.
    const o = outcome({ skip: 'tehdit', checklist: 'serbest' });
    expect(front(tr).cozumluSoru.cevap).toContain(`${o.reported} bulgu; en ağırı ${sev.tr[o.worst!]}`);
    expect(front(en).cozumluSoru.cevap).toContain(`${o.reported === 2 ? 'two' : o.reported} findings; the worst is ${sev.en[o.worst!]}`);
  });

  it('sorularda doğru cevap: aşama ve liste, ön görüşme, sıradan testler, etki', () => {
    for (const [text, answers] of [
      [tr, ['aşamalarını sıralar', 'Ön görüşme', 'sıradan ama gerekli', 'nereye kadar']],
      [en, ['orders the phases', 'Pre-engagement', 'Routine but needed', 'how far']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Metodoloji deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = metodolojiLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['phases', 'findings', 'statuses', 'reasons', 'severities', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['skips', 'checklists'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.scene.phases)).toEqual([...PHASES].sort());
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
          const s = metodolojiLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(metodolojiLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin raporunu ve kaçan bulguların nedenini söyler', () => {
    const s = metodolojiLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      if (!o.started) {
        expect(r).toContain('Test başlamaz');
        continue;
      }
      if (p.skip === 'rapor') expect(r).toContain(`${FINDINGS.filter((x) => o.found[x]).length} bulgu bulundu`);
      else if (o.worst) expect(r).toContain(`${o.reported} bulgu var; en ağırı ${s.scene.severities[o.worst]}`);
      else expect(r).toContain('hiç bulgu yok');
      expect(r.includes('Liste olmadan')).toBe(FINDINGS.some((x) => o.reason[x] === 'liste'));
      expect(r.includes('hesap kilitleme')).toBe(o.reason.kilit === 'liste');
      expect(r.includes('IDOR denenmedi')).toBe(o.reason.idor === 'tehdit');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = metodolojiLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Metodoloji sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [METODOLOJI_WIDE, METODOLOJI_NARROW] as MetodolojiLayout[])
      for (const lang of LANGS) {
        const s = metodolojiLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['phases', v.phases],
          ['tests', v.tests],
          ['report', v.report],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Aşamalar: daire ve ad sığar, son aşama kutunun içindedir, satırlar üst üste binmez.
        const r = fs * 0.62;
        if (textWidth(s.ptes, fs) > inner(v.phases)) problems.push(`${tag} ${s.ptes} sığmaz`);
        for (const t of Object.values(s.phases)) if (2 * r + 6 + textWidth(t, fs - 1) > inner(v.phases)) problems.push(`${tag} ${t} sığmaz`);
        if (phaseY(v, PHASES.length - 1) + 4 > v.phases[3]) problems.push(`${tag} aşamalar taşar`);
        if (phaseY(v, 1) - phaseY(v, 0) < 2 * r + 2) problems.push(`${tag} daireler çakışır`);
        if (phaseY(v, 0) - fs - 2 < rowY(v, v.phases, 0)) problems.push(`${tag} ilk aşama başlığa değer`);
        // Testler: kimlik ve ad yan yana, altında durum satırı.
        const idW = 7.6 * (fs - 1) * 0.6 + 6;
        for (const t of [s.wstg, s.free]) if (textWidth(t, fs) > inner(v.tests)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of Object.values(s.findings)) if (idW + textWidth(t, fs - 1) > inner(v.tests)) problems.push(`${tag} ${t} sığmaz`);
        const second = [
          ...Object.values(s.reasons).map((x) => `${s.statuses.kacti}, ${x}`),
          ...Object.values(s.statuses).flatMap((st) => Object.values(s.severities).map((x) => `${st}, ${x}`)),
        ];
        for (const t of second) if (idW + textWidth(t, fs - 2) > inner(v.tests)) problems.push(`${tag} ${t} sığmaz`);
        if (testY(v, FINDINGS.length - 1) + fs + 1 + 4 > v.tests[3]) problems.push(`${tag} testler taşar`);
        if (testY(v, 1) - testY(v, 0) < 2 * fs + 6) problems.push(`${tag} test satırları sıkışık`);
        // Rapor.
        const sums = [s.none, s.noReport, s.noTest, s.empty, ...Object.values(s.severities).map((w) => s.summary.replace('{n}', '5').replace('{w}', w))];
        for (const t of sums) if (textWidth(t, fs - 1) > inner(v.report)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.report, 1) + 4 > v.report[3]) problems.push(`${tag} rapor taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(METODOLOJI_NARROW.height).toBeLessThanOrEqual(290);
  });
});
