import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { zafiyetTaramaLabTexts } from '../src/i18n/zafiyettarama-deney.ts';
import { saidOf, ZAFIYETTARAMA_PARTS } from '../src/components/sahneler/ZafiyetTaramaSahnesi.tsx';
import {
  ALL_PARAMS,
  CHECK_END,
  CHECKS,
  checkRow,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  outcome,
  rowY,
  TARGET_IP,
  textWidth,
  visible,
  ZAFIYETTARAMA_NARROW,
  ZAFIYETTARAMA_WIDE,
  type Box,
  type Params,
  type Stage,
  type ZafiyetTaramaLayout,
} from '../src/lib/zafiyettarama.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'tarama', p });
const SAFE_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/;
const verdicts = (p: Params) => Object.fromEntries(outcome(p).results.map((r) => [r.check.id, r.verdict]));

describe('Zafiyet tarama benzetimi', () => {
  it('elle: kimliksiz ve kimlikli, eski ve yamalı, güvenli kontroller', () => {
    expect(verdicts({ mode: 'kimliksiz', target: 'eski', safety: 'acik' })).toEqual({ 'web-surum': 'dogru', tls10: 'dogru', 'yerel-paket': 'kacan', cokme: 'kacan' });
    expect(verdicts({ mode: 'kimliksiz', target: 'yamali', safety: 'acik' })).toEqual({ 'web-surum': 'yanlis-alarm', tls10: 'dogru', 'yerel-paket': 'temiz', cokme: 'atlandi' });
    expect(verdicts({ mode: 'kimlikli', target: 'yamali', safety: 'acik' })).toEqual({ 'web-surum': 'temiz', tls10: 'dogru', 'yerel-paket': 'temiz', cokme: 'temiz' });
    expect(verdicts({ mode: 'kimlikli', target: 'eski', safety: 'kapali' })).toEqual({ 'web-surum': 'dogru', tls10: 'dogru', 'yerel-paket': 'dogru', cokme: 'dogru' });
    expect(verdicts({ mode: 'kimlikli', target: 'yamali', safety: 'kapali' }).cokme).toBe('temiz');
    expect(outcome({ mode: 'kimlikli', target: 'eski', safety: 'kapali' })).toMatchObject({ truePos: 4, falsePos: 0, missed: 0, crashed: true });
    expect(outcome({ mode: 'kimlikli', target: 'eski', safety: 'acik' })).toMatchObject({ truePos: 4, missed: 0, crashed: false });
    expect(outcome({ mode: 'kimliksiz', target: 'eski', safety: 'kapali' })).toMatchObject({ truePos: 3, missed: 1, crashed: true });
    expect(outcome({ mode: 'kimliksiz', target: 'yamali', safety: 'kapali' })).toMatchObject({ truePos: 1, falsePos: 1, crashed: false });
  });

  it('kural: kimlikli tarama yanlış alarm vermez; yerel zafiyet yalnız oturumla görünür; çökme yalnız güvenli kontroller kapalı ve sunucu eskiyken olur', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect(o.truePos + o.falsePos + o.missed + o.results.filter((r) => r.verdict === 'temiz' || r.verdict === 'atlandi').length).toBe(CHECKS.length);
      expect(o.truePos).toBeGreaterThan(0);
      if (p.mode === 'kimlikli') expect(o.falsePos).toBe(0);
      expect(o.crashed).toBe(p.safety === 'kapali' && p.target === 'eski');
      for (const r of o.results) {
        expect(r.verdict === 'dogru').toBe(r.real && r.flagged);
        expect(r.verdict === 'yanlis-alarm').toBe(!r.real && r.flagged);
        if (r.check.remote === 'yok' && !r.check.dangerous) expect(r.flagged).toBe(p.mode === 'kimlikli' && r.real);
        // Kimlikli tarama çökme hatasını paket sürümünden bulur; kimliksiz tarama yalnız tetikleyerek, güvenli kontroller kapalıyken.
        if (r.check.dangerous) {
          expect(r.ran).toBe(p.mode === 'kimlikli' || p.safety === 'kapali');
          expect(r.triggered).toBe(p.safety === 'kapali');
          expect(r.verdict).toBe(r.ran ? (r.real ? 'dogru' : 'temiz') : r.real ? 'kacan' : 'atlandi');
        }
        // Ayar sorunu paket güncellemesiyle kapanmaz.
        if (r.check.remote === 'ayar') expect(r.real).toBe(true);
      }
    }
    expect(TARGET_IP).toMatch(SAFE_IP);
  });

  it('kontroller sırayla bulgu yazar; karar ve çökme zamanında gelir', () => {
    for (const p of ALL_PARAMS) {
      const order = { bekliyor: 0, bulgu: 1, karar: 2 };
      const last: Record<string, number> = {};
      let wasCrashed = false;
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        for (const c of CHECKS) {
          const now = order[v.checks[c.id]!];
          expect(now).toBeGreaterThanOrEqual(last[c.id] ?? 0);
          last[c.id] = now;
        }
        if (q >= CHECK_END && q < 0.85) expect(Object.values(v.checks).every((s) => s === 'bulgu')).toBe(true);
        if (wasCrashed) expect(v.crashed).toBe(true);
        wasCrashed = v.crashed;
      }
      expect(visible(full(p), 1).crashed).toBe(outcome(p).crashed);
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.crashed, bos.done, Object.values(bos.checks).every((s) => s === 'bekliyor')]).toEqual([false, false, true]);
  });

  it('ders adımları: kimliksiz, yanlış alarm, kimlikli ve güvenli kontroller kapalı', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'kimliksiz', 'yanlis-alarm', 'kimlikli', 'guvenli-kapali']);
    expect(LESSON_STAGES.slice(1).map((s) => [outcome(s.p).truePos, outcome(s.p).falsePos])).toEqual([
      [2, 0],
      [1, 1],
      [1, 0],
      [3, 0],
    ]);
    expect(outcome(LESSON_STAGES[4]!.p).crashed).toBe(true);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ mode: 'kimliksiz', target: 'yamali', safety: 'kapali' }).stages]) {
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

describe('Zafiyet tarama dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/22-tarama-zafiyet/zafiyet-tarama/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; adresler güvenli bloklardan', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of ZAFIYETTARAMA_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      const body = text.slice(0, text.indexOf('\nkaynaklar:')) + text.slice(text.indexOf('\ncihazlar:'));
      for (const ip of body.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? []) expect(ip).toMatch(SAFE_IP);
    }
  });

  it('ders metinlerinde cümle küçük harfle başlamaz', () => {
    for (const text of [tr, en]) {
      const body = text.slice(text.indexOf('\ncozumluSoru:'));
      const lines = body.split('\n').map((l) => l.replace(/^\s*(-\s+)?([\w-]+:\s*)?/, '')).filter(Boolean);
      for (const l of lines) expect(/(^|\. )[a-zçğıöşü]/.test(l), l).toBe(false);
    }
  });

  it('adım metinleri ve çözümlü soru benzetimden gelir', () => {
    const t = front(tr).adimlar;
    const e = front(en).adimlar;
    const a = outcome({ mode: 'kimliksiz', target: 'eski', safety: 'acik' });
    const b = outcome({ mode: 'kimliksiz', target: 'yamali', safety: 'acik' });
    const c = outcome({ mode: 'kimlikli', target: 'yamali', safety: 'acik' });
    expect(t.kimliksiz!.metin).toContain(`${a.truePos} doğru bulgu`);
    expect(e.kimliksiz!.metin).toContain(`${a.truePos} true findings`);
    expect(t['yanlis-alarm']!.metin).toContain(`${b.falsePos} yanlış alarm`);
    expect(e['yanlis-alarm']!.metin).toContain(`${b.falsePos} false alarm`);
    expect(t.kimlikli!.metin).toContain(`yanlış alarm ${c.falsePos}`);
    expect(e.kimlikli!.metin).toContain(`false alarms ${c.falsePos}`);
    const d = outcome(LESSON_STAGES[4]!.p);
    expect(t['guvenli-kapali']!.metin).toContain(`${d.truePos} doğru bulgu`);
    expect(e['guvenli-kapali']!.metin).toContain(`${d.truePos} true findings`);
    expect(front(tr).cozumluSoru.cevap).toContain(`Kimliksiz tarama ${b.truePos} doğru bulgu ve ${b.falsePos} yanlış alarm`);
    expect(front(tr).cozumluSoru.cevap).toContain(`kimlikli tarama ${c.truePos} doğru bulgu`);
    expect(front(en).cozumluSoru.cevap).toContain(`gives ${b.truePos} true finding and ${b.falsePos} false alarm`);
  });

  it('sorularda doğru cevap: sürüm numarası, yerel paket, servisi çökertir, elle doğrulanır', () => {
    for (const [text, answers] of [
      [tr, ['sürüm numarasını değiştirmeden', 'yerel bir paketteki', 'çökertebilir', 'elle doğrulanır']],
      [en, ['without changing the upstream version number', 'local package', 'crash the live service', 'checked by hand']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Zafiyet tarama deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = zafiyetTaramaLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['targets', 'modes', 'safety', 'status', 'reports', 'checks', 'said', 'verdicts', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['modes', 'targets', 'safeties'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.scene.checks)).toEqual(CHECKS.map((c) => c.id).sort());
    expect(keysOf(a.names)).toEqual(CHECKS.map((c) => c.id).sort());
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
          const s = zafiyetTaramaLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
          if (/(^|\. )[a-zçğıöşü]/.test(r.metin)) problems.push(`${lang} küçük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(zafiyetTaramaLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = zafiyetTaramaLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      expect(r).toContain(`Doğru bulgu sayısı ${o.truePos}`);
      for (const x of o.results.filter((y) => y.verdict === 'dogru')) expect(r).toContain(s.names[x.check.id as keyof typeof s.names]);
      expect(r.includes('Yanlış alarm')).toBe(o.falsePos > 0);
      expect(r.includes('Kaçan zafiyet')).toBe(o.results.some((x) => x.verdict === 'kacan' && !x.check.dangerous));
      expect(r.includes('bulunamadı')).toBe(o.results.some((x) => x.verdict === 'kacan' && x.check.dangerous));
      expect(r.includes('servis çöker')).toBe(o.crashed);
      expect(r.includes('paketin sürümünden bulur')).toBe(p.mode === 'kimlikli' && p.target === 'eski');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = zafiyetTaramaLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Zafiyet tarama sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [ZAFIYETTARAMA_WIDE, ZAFIYETTARAMA_NARROW] as ZafiyetTaramaLayout[])
      for (const lang of LANGS) {
        const s = zafiyetTaramaLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['server', v.server],
          ['report', v.report],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Sunucu: beş satır, raf çizimi ve durum etiketi.
        if (textWidth(s.server, fs) > inner(v.server)) problems.push(`${tag} sunucu başlığı sığmaz`);
        for (const t of [TARGET_IP, ...Object.values(s.targets), ...Object.values(s.modes), ...Object.values(s.safety)]) if (textWidth(t, fs - 2) > inner(v.server)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of Object.values(s.status)) if (textWidth(t, fs - 1) + 12 > inner(v.server)) problems.push(`${tag} ${t} sığmaz`);
        const badgeTop = v.server[3] - v.pad - (v.width < 500 ? 22 : 28);
        if (rowY(v, v.server, 4) + 2 * v.pad + 12 > badgeTop - v.pad) problems.push(`${tag} raf sığmaz`);
        // Rapor: başlık ve dört satır; her satırda ad, söylenen ve karar.
        for (const t of [s.report, ...Object.values(s.reports)]) if (textWidth(t, fs) > inner(v.report)) problems.push(`${tag} ${t} sığmaz`);
        CHECKS.forEach((c, k) => {
          const b = checkRow(v, k);
          if (b[3] + 4 > v.report[3]) problems.push(`${tag} ${c.id} satırı taşar`);
          if (k > 0 && overlap(b, checkRow(v, k - 1))) problems.push(`${tag} ${c.id} satırı çakışır`);
          if (textWidth(s.checks[c.id as keyof typeof s.checks], fs - 2) + 16 > b[1] - b[0]) problems.push(`${tag} ${c.id} adı sığmaz`);
        });
        if (checkRow(v, 0)[2] < rowY(v, v.report, 0) + 2) problems.push(`${tag} satırlar başlığa değer`);
        const w = checkRow(v, 0)[1] - checkRow(v, 0)[0];
        for (const p of ALL_PARAMS)
          for (const r of outcome(p).results) if (textWidth(s.said[saidOf(r)], fs - 2) + textWidth(s.verdicts[r.verdict], fs - 2) + 24 > w) problems.push(`${tag} ${r.check.id} söylenen ve karar çakışır`);
        // Sonuç: iki sütun, iki satır.
        const col = (v.result[1] - v.result[0]) / 2 - v.pad;
        for (const t of [s.truePos.replace('{t}', '4'), s.falsePos.replace('{f}', '1'), s.missed.replace('{m}', '2'), s.crashed, s.waiting]) if (textWidth(t, fs - 1) > col) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.result, 2) + 4 > v.result[3]) problems.push(`${tag} sonuç taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(ZAFIYETTARAMA_NARROW.height).toBeLessThanOrEqual(290);
  });
});
