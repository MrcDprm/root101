import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { cvssLabTexts } from '../src/i18n/cvss-deney.ts';
import { chipText, CVSS_PARTS, TICKS } from '../src/components/sahneler/CvssSahnesi.tsx';
import {
  ALL_VECTORS,
  bar,
  barLabelY,
  chip,
  CVSS_NARROW,
  CVSS_WIDE,
  EXAMPLES,
  exampleOf,
  experiment,
  EXPLOIT_END,
  EXPLOIT_METRICS,
  frameAt,
  IMPACT_END,
  IMPACT_METRICS,
  LESSON_STAGES,
  lesson,
  METRIC_VALUES,
  oneDecimal,
  roundup,
  rowY,
  scale,
  score,
  SCORE_AT,
  severityOf,
  textWidth,
  vectorString,
  visible,
  type Box,
  type CvssLayout,
  type Metric,
  type Vector,
} from '../src/lib/cvss.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const ex = (id: string) => EXAMPLES.find((e) => e.id === id)!.v;
const parseVector = (s: string): Vector => {
  const m = Object.fromEntries(s.split('/').slice(1).map((x) => x.split(':') as [string, string]));
  return { av: m.AV, ac: m.AC, pr: m.PR, ui: m.UI, s: m.S, c: m.C, i: m.I, a: m.A } as Vector;
};

describe('CVSS 3.1 hesabı', () => {
  it('elle: bilinen vektörlerin temel puanları', () => {
    // FIRST'ün hesaplayıcısıyla ve NVD kayıtlarıyla aynı puanlar.
    const known: [string, number][] = [
      ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 9.8],
      ['CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', 8.8],
      ['CVSS:3.1/AV:L/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H', 7.8],
      ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H', 10],
      ['CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 6.1],
      ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 7.5],
      ['CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:N/A:N', 5.9],
      ['CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', 7.8],
      ['CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:C/C:H/I:H/A:H', 9.1],
      ['CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H', 9.9],
      ['CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N', 5.4],
      ['CVSS:3.1/AV:P/AC:H/PR:H/UI:R/S:U/C:L/I:N/A:N', 1.6],
      ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N', 0],
    ];
    for (const [s, b] of known) {
      expect(score(parseVector(s)).base, s).toBe(b);
      expect(vectorString(parseVector(s))).toBe(s);
    }
    expect(EXAMPLES.map((e) => score(e.v).base)).toEqual([9.8, 8.8, 7.8, 10, 6.1, 7.5]);
    expect(EXAMPLES.find((e) => e.cve)?.id).toBe('log4shell');
    expect([roundup(4.0000001), roundup(4.02), roundup(4), roundup(8.708)]).toEqual([4, 4.1, 4, 8.8]);
    expect([0, 0.1, 3.9, 4, 6.9, 7, 8.9, 9, 10].map(severityOf)).toEqual(['yok', 'dusuk', 'dusuk', 'orta', 'orta', 'yuksek', 'yuksek', 'kritik', 'kritik']);
  });

  it('kural: puan 0 ile 10 arasında, bir ondalık; etki yoksa 0; her ölçütte daha tehlikeli değer puanı düşürmez', () => {
    expect(ALL_VECTORS).toHaveLength(4 * 2 * 3 * 2 * 2 * 27);
    const key = (v: Vector) => vectorString(v);
    const base = new Map(ALL_VECTORS.map((v) => [key(v), score(v).base]));
    for (const v of ALL_VECTORS) {
      const s = score(v);
      expect(s.base).toBeGreaterThanOrEqual(0);
      expect(s.base).toBeLessThanOrEqual(10);
      expect(Math.round(s.base * 10) / 10).toBe(s.base);
      expect(s.base === 0).toBe(v.c === 'N' && v.i === 'N' && v.a === 'N');
      expect(s.capped).toBe(s.raw > 10);
      if (s.capped) expect(s.base).toBe(10);
      expect(s.severity).toBe(severityOf(s.base));
      // Her ölçütte bir sonraki değer daha az tehlikelidir; kapsam dışında puan artmaz.
      for (const m of [...EXPLOIT_METRICS, 'c', 'i', 'a'] as Metric[]) {
        const values = METRIC_VALUES[m];
        const k = values.indexOf(v[m]);
        if (k + 1 < values.length) expect(base.get(key({ ...v, [m]: values[k + 1] } as Vector))!).toBeLessThanOrEqual(s.base);
      }
      // Kapsamın değişmesi puanı düşürmez.
      if (v.s === 'U') expect(base.get(key({ ...v, s: 'C' }))!).toBeGreaterThanOrEqual(s.base);
    }
  });

  it('hesap sırayla görünür: önce sömürülebilirlik, sonra etki, en son puan', () => {
    const st = { id: 'x', show: 'hesap' as const, v: ex('uzaktan-kod') };
    let last = { exploit: 0, impact: 0, score: false };
    for (let i = 0; i <= 400; i++) {
      const q = i / 400;
      const s = visible(st, q);
      expect(s.exploit).toBeGreaterThanOrEqual(last.exploit);
      expect(s.impact).toBeGreaterThanOrEqual(last.impact);
      if (last.score) expect(s.score).toBe(true);
      if (s.impact > 0) expect(s.exploit).toBe(1);
      if (s.score) expect(s.impact).toBe(1);
      last = s;
    }
    expect([EXPLOIT_END < IMPACT_END, IMPACT_END < SCORE_AT]).toEqual([true, true]);
    expect(visible({ ...st, show: 'bos' }, 1)).toEqual({ exploit: 0, impact: 0, score: false, done: false });
  });

  it('ders adımları: uzaktan, giriş, yerel ve kapsamı değişen Log4Shell', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'uzaktan', 'giris', 'yerel', 'kapsam']);
    expect(LESSON_STAGES.slice(1).map((s) => score(s.v).base)).toEqual([9.8, 8.8, 7.8, 10]);
    expect(score(LESSON_STAGES[4]!.v).capped).toBe(true);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment(ex('xss')).stages]) {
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

describe('CVE ve CVSS dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/22-tarama-zafiyet/cve-cvss/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { soru: string; cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; yazım kurallarına uyar', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of CVSS_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      expect(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(text)).toBe(false);
    }
  });

  it('ders metinlerinde cümle küçük harfle başlamaz', () => {
    for (const text of [tr, en]) {
      const body = text.slice(text.indexOf('\ncozumluSoru:'));
      const lines = body.split('\n').map((l) => l.replace(/^\s*(-\s+)?([\w-]+:\s*)?/, '')).filter(Boolean);
      for (const l of lines) expect(/(^|\. )[a-zçğıöşü]/.test(l), l).toBe(false);
    }
  });

  it('adım metinleri ve çözümlü soru hesaptan gelir', () => {
    const t = front(tr);
    const e = front(en);
    const num = (x: string, lang: 'tr' | 'en') => localNumbers(x, lang);
    for (const s of LESSON_STAGES.slice(1)) {
      const sc = score(s.v);
      const parts = [oneDecimal(sc.exploitability), sc.base.toFixed(1)];
      for (const p of parts) {
        expect(t.adimlar[s.id]!.metin, s.id).toContain(num(p, 'tr'));
        expect(e.adimlar[s.id]!.metin, s.id).toContain(p);
      }
    }
    expect(t.adimlar.uzaktan!.metin).toContain(`etki ${num(oneDecimal(score(ex('uzaktan-kod')).impact), 'tr')}`);
    expect(t.adimlar.kapsam!.metin).toContain(`Etki ${num(oneDecimal(score(ex('log4shell')).impact), 'tr')}`);
    expect(e.adimlar.kapsam!.metin).toContain(`Impact becomes ${oneDecimal(score(ex('log4shell')).impact)}`);
    const v = parseVector(`CVSS:3.1/${/AV:\S+/.exec(t.cozumluSoru.soru)![0].replace(/\.$/, '')}`);
    expect(v).toEqual(ex('girisli-kod'));
    expect(/AV:\S+/.exec(e.cozumluSoru.soru)![0]).toBe(/AV:\S+/.exec(t.cozumluSoru.soru)![0]);
    expect(t.cozumluSoru.cevap).toContain(`Temel puan ${num(score(v).base.toFixed(1), 'tr')}, önem derecesi Yüksek`);
    expect(e.cozumluSoru.cevap).toContain(`The base score is ${score(v).base.toFixed(1)} and the severity is High`);
    expect(t.cozumluSoru.cevap).toContain(num(score(ex('uzaktan-kod')).base.toFixed(1), 'tr'));
  });

  it('sorularda doğru cevap: tek kimlik, sömürülebilirlik, başka bileşen, ortam', () => {
    for (const [text, answers] of [
      [tr, ['tek bir kimlik', 'Sömürülebilirlik alt puanı küçülür', 'başka bir bileşeni', 'ortam bilgisini']],
      [en, ['single identifier', 'exploitability subscore gets smaller', 'another component', 'environment']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('CVE ve CVSS deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar; her değerin adı var', () => {
    const { tr: a, en: b } = cvssLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['examples', 'severities', 'foot', 'values'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['examples', 'metrics', 'values'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    for (const lang of LANGS) {
      const s = cvssLabTexts[lang];
      expect(keysOf(s.scene.examples)).toEqual(EXAMPLES.map((e) => e.id).sort());
      expect(keysOf(s.controls.examples)).toEqual(EXAMPLES.map((e) => e.id).sort());
      for (const m of Object.keys(METRIC_VALUES) as Metric[]) {
        expect(keysOf(s.scene.values[m])).toEqual([...METRIC_VALUES[m]].sort());
        expect(s.controls.metrics[m]).toBeTruthy();
      }
    }
  });

  it('her vektörde her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const v of ALL_VECTORS) {
      const lab = experiment(v);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = cvssLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          const out = [r.baslik, localNumbers(r.metin, lang)];
          for (const o of out) if (!o || /\{\w+\}|@|\||undefined|NaN/.test(o) || STYLE.test(o)) problems.push(`${lang} ${vectorString(v)}: ${o}`);
          if (lang === 'tr' && /\d\.\d/.test(out[1]!)) problems.push(`tr nokta: ${out[1]}`);
          if (/(^|\. )[a-zçğıöşü]/.test(r.metin)) problems.push(`${lang} küçük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(cvssLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin hesabın sonucunu söyler', () => {
    const s = cvssLabTexts.tr;
    for (const v of ALL_VECTORS) {
      const sc = score(v);
      const lab = experiment(v);
      const r = localNumbers(renderText(lab.texts[1]!, s.steps, s.names, s.and).metin, 'tr');
      expect(r).toContain(`Temel puan ${localNumbers(sc.base.toFixed(1), 'tr')}, önem derecesi ${s.names[`sev-${sc.severity}`]}`);
      expect(r).toContain(`Sömürülebilirlik alt puanı ${localNumbers(oneDecimal(sc.exploitability), 'tr')}`);
      expect(r.includes('Kapsam değişir')).toBe(sc.iss > 0 && v.s === 'C');
      // Yetkinin ağırlığı yalnız yetki gerektiren vektörde artar.
      expect(r.includes('ağırlığı da artar')).toBe(sc.iss > 0 && v.s === 'C' && v.pr !== 'N');
      expect(r.includes('10 ile sınırlanır')).toBe(sc.capped);
      expect(r.includes('temel puan doğrudan 0')).toBe(sc.iss === 0);
      const hazir = renderText(lab.texts[0]!, s.steps, s.names, s.and).metin;
      expect(hazir.includes('örnekle aynı')).toBe(exampleOf(v) !== undefined);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = cvssLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('CVE ve CVSS sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
    for (const v of [CVSS_WIDE, CVSS_NARROW] as CvssLayout[])
      for (const lang of LANGS) {
        const s = cvssLabTexts[lang].scene;
        const fs = v.font;
        const narrow = v.width < 500;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['record', v.record],
          ['exploit', v.exploit],
          ['impact', v.impact],
          ['score', v.score],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Kayıt: başlık ve sağda CVE ya da etiket; ad; vektör.
        for (const right of ['CVE-2021-44228', s.example, s.custom]) if (textWidth(s.record, fs) + textWidth(right, fs - 1) + 12 > inner(v.record)) problems.push(`${tag} kayıt başlığı sığmaz`);
        for (const t of [...Object.values(s.examples), s.custom]) if (textWidth(t, fs - 1) > inner(v.record)) problems.push(`${tag} ${t} sığmaz`);
        if (textWidth(vectorString(EXAMPLES[0]!.v), fs - 2) > inner(v.record)) problems.push(`${tag} vektör sığmaz`);
        if (rowY(v, v.record, 2) + 4 > v.record[3]) problems.push(`${tag} kayıt taşar`);
        // Ölçüt kutuları: başlık, dört kart, alt puan yazısı ve çubuk.
        for (const [box, heading, metrics] of [
          [v.exploit, s.exploit, EXPLOIT_METRICS],
          [v.impact, s.impact, IMPACT_METRICS],
        ] as const) {
          if (textWidth(heading, fs) > inner(box)) problems.push(`${tag} ${heading} sığmaz`);
          metrics.forEach((m, k) => {
            const c = chip(v, box, k);
            if (!inside(c, box)) problems.push(`${tag} ${m} kartı taşar`);
            if (c[2] < rowY(v, box, 0) + 2) problems.push(`${tag} ${m} kartı başlığa değer`);
            for (const value of METRIC_VALUES[m]) {
              const text = chipText(s, m, { ...EXAMPLES[0]!.v, [m]: value } as Vector);
              if (textWidth(text, fs - 2) + 14 > c[1] - c[0]) problems.push(`${tag} ${text} sığmaz`);
            }
          });
          const b = bar(v, box);
          if (barLabelY(v, box) - fs < chip(v, box, 3)[3]) problems.push(`${tag} alt puan yazısı karta değer`);
          if (b[3] + 4 > box[3]) problems.push(`${tag} çubuk taşar`);
          if (textWidth(s.subscore, fs - 2) + textWidth('10.0', fs - 1) + 8 > b[1] - b[0]) problems.push(`${tag} alt puan sığmaz`);
        }
        // Puan: başlık, büyük puan ve önem; sağda ölçek, işaretin yazısı ve sayılar.
        const P = v.score;
        const sv = scale(v);
        const big = narrow ? 28 : 40;
        const left = P[0] + v.pad;
        for (const sev of Object.values(s.severities)) if (left + textWidth('10.0', big) + 8 + textWidth(sev, fs + (narrow ? 0 : 2)) > sv[0] - 4) problems.push(`${tag} ${sev} ölçeğe değer`);
        if (left + textWidth(s.waiting, fs - 1) > sv[0] - 4) problems.push(`${tag} bekleme yazısı ölçeğe değer`);
        if (left + textWidth(s.score, fs) > sv[0] - 4) problems.push(`${tag} puan başlığı ölçeğe değer`);
        if (!inside(sv, P)) problems.push(`${tag} ölçek taşar`);
        if (sv[2] - 10 - fs < P[2]) problems.push(`${tag} işaret yazısı kutudan çıkar`);
        if (sv[3] + fs + 2 > P[3] - 2) problems.push(`${tag} ölçek sayıları taşar`);
        const sw = sv[1] - sv[0];
        for (let k = 1; k < TICKS.length; k++) {
          const gap = (sw * (TICKS[k]! - TICKS[k - 1]!)) / 10;
          if (gap < (textWidth(String(TICKS[k]), fs - 2) + textWidth(String(TICKS[k - 1]), fs - 2)) / 2 + 3) problems.push(`${tag} ölçek sayıları çakışır`);
        }
        for (const sev of Object.values(s.severities)) if (textWidth(sev, fs - 1) > sw) problems.push(`${tag} ${sev} ölçeğe sığmaz`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((narrow ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(CVSS_NARROW.height).toBeLessThanOrEqual(290);
  });
});
