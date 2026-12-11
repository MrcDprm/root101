import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { dnsKesifLabTexts } from '../src/i18n/dnskesif-deney.ts';
import { DNSKESIF_PARTS } from '../src/components/sahneler/DnsKesifSahnesi.tsx';
import {
  ALL_PARAMS,
  ASK_END,
  CERTIFIED,
  chip,
  DNSKESIF_NARROW,
  DNSKESIF_WIDE,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  NAMES,
  outcome,
  rowY,
  textWidth,
  visible,
  WILDCARD_IP,
  WORDLIST,
  ZONE,
  ZONE_RECORDS,
  type Box,
  type DnsKesifLayout,
  type Params,
  type Stage,
} from '../src/lib/dnskesif.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'sorgu', p });
// Belgeleme blokları, RFC 5737, ya da iç ağ, RFC 1918.
const SAFE_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$|^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

describe('DNS keşfi benzetimi', () => {
  it('elle: üç yöntem, üç ayar', () => {
    expect(outcome({ method: 'axfr', config: 'acik' })).toMatchObject({ found: [...NAMES], missed: [], fake: [], touches: 1, refused: false, leak: true });
    expect(outcome({ method: 'axfr', config: 'kapali' })).toMatchObject({ found: [], touches: 1, refused: true, leak: false });
    expect(outcome({ method: 'axfr', config: 'joker' }).refused).toBe(true);
    expect(outcome({ method: 'sozluk', config: 'kapali' })).toMatchObject({ found: ['www', 'mail', 'vpn', 'portal', 'test'], missed: ['intranet', 'yedek-db'], fake: [], touches: 6 });
    expect(outcome({ method: 'sozluk', config: 'joker' })).toMatchObject({ found: ['www', 'mail', 'vpn', 'portal', 'test'], fake: ['dev'], touches: 6 });
    expect(outcome({ method: 'ct', config: 'acik' })).toMatchObject({ found: ['www', 'vpn', 'portal', 'test'], touches: 0, leak: false });
    expect(outcome({ method: 'axfr', config: 'acik' }).queries[0]!.answer).toEqual({ kind: 'records', n: ZONE_RECORDS });
  });

  it('kural: aktarım yalnız açıkken gelir; joker yalnız sözlüğü bozar; sertifika kayıtları ayardan bağımsızdır ve iz bırakmaz', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect([...o.found, ...o.missed].sort()).toEqual([...NAMES].sort());
      expect(o.leak).toBe(o.found.includes('intranet'));
      expect(o.fake.length > 0).toBe(p.method === 'sozluk' && p.config === 'joker');
      // Sızıntı ve sahte sonuç hiç birlikte çıkmaz; sahnede aynı yere yazılırlar.
      expect(o.leak && o.fake.length > 0).toBe(false);
      if (p.method === 'axfr') expect(o.refused).toBe(p.config !== 'acik');
      if (p.method === 'ct') expect(o).toEqual(outcome({ method: 'ct', config: 'kapali' }));
      expect(o.touches).toBe(p.method === 'ct' ? 0 : o.queries.length);
      // Sözlük yalnız içindeki adları bulur.
      if (p.method === 'sozluk') for (const n of o.found) expect(WORDLIST as readonly string[]).toContain(n);
    }
    for (const ip of [...Object.values(ZONE), WILDCARD_IP]) expect(ip).toMatch(SAFE_IP);
    // Joker adres gerçek bir adın adresi olamaz; yoksa joker ayıklama kuralı gerçek adı da sahte sayar.
    expect(Object.values(ZONE)).not.toContain(WILDCARD_IP);
    for (const n of CERTIFIED) expect(NAMES).toContain(n);
  });

  it('sorgular sırayla sorulur ve cevaplanır; ad cevabı gelince bulunur; kaçanlar en sonda', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      let lastAnswered = 0;
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        expect(v.answered).toBeLessThanOrEqual(v.asked);
        expect(v.answered).toBeGreaterThanOrEqual(lastAnswered);
        lastAnswered = v.answered;
        const known = new Set(o.queries.slice(0, v.answered).flatMap((x) => x.finds));
        for (const n of NAMES) {
          if (v.names[n] === 'bulundu') expect(known.has(n)).toBe(true);
          if (v.names[n] === 'kacti') expect(v.done).toBe(true);
        }
        expect(v.touches).toBe(o.queries.slice(0, v.asked).filter((x) => x.touches).length);
        if (q >= ASK_END) expect(v.answered).toBe(o.queries.length);
      }
      const end = visible(full(p), 1);
      for (const n of NAMES) expect(end.names[n]).toBe(o.found.includes(n) ? 'bulundu' : 'kacti');
      expect(end.touches).toBe(o.touches);
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.asked, bos.touches, bos.done, Object.values(bos.names).every((s) => s === 'bilinmiyor')]).toEqual([0, 0, false, true]);
  });

  it('ders adımları: açık ve kapalı aktarım, sözlük ve joker', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'axfr-acik', 'axfr-kapali', 'sozluk', 'joker']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).found.length)).toEqual([7, 0, 5, 5]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ method: 'ct', config: 'joker' }).stages]) {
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

describe('DNS keşfi dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/21-sizma-testi-kesif/dns-kesfi/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; adresler güvenli bloklardan', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of DNSKESIF_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      for (const ip of text.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? []) expect(ip).toMatch(SAFE_IP);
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
    expect(t['axfr-acik']!.metin).toContain(`${ZONE_RECORDS} kayıt`);
    expect(e['axfr-acik']!.metin).toContain(`${ZONE_RECORDS} records`);
    expect(t['axfr-acik']!.metin).toContain(ZONE.intranet);
    const s = outcome({ method: 'sozluk', config: 'kapali' });
    expect(t.sozluk!.metin).toContain(`${s.touches} sorgu`);
    expect(e.sozluk!.metin).toContain(`${s.touches} queries`);
    expect(t.joker!.metin).toContain(WILDCARD_IP);
    const ct = outcome({ method: 'ct', config: 'kapali' });
    expect(front(tr).cozumluSoru.cevap).toContain(`${s.touches} sorguyla ${s.found.length} ad`);
    expect(front(tr).cozumluSoru.cevap).toContain(`${ct.found.length} ad bulur`);
    expect(front(en).cozumluSoru.cevap).toContain(`finds ${s.found.length} names with ${s.touches} queries`);
  });

  it('sorularda doğru cevap: tek sorguda tamamı, sözlükte yok, sahte olabilir, sertifika kayıtları', () => {
    for (const [text, answers] of [
      [tr, ['bölgenin tamamını', 'sözlükte yoktur', 'sahte olabilir', 'Sertifika kayıtları']],
      [en, ['whole zone', 'not on the wordlist', 'may be fake', 'Certificate logs']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('DNS keşfi deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = dnsKesifLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['methods', 'answers', 'states', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['methods', 'configs'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = dnsKesifLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
          // Cümle küçük harfle başlamaz.
          if (/(^|\. )[a-zçğıöşü]/.test(r.metin)) problems.push(`${lang} küçük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(dnsKesifLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = dnsKesifLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      expect(r.includes('REFUSED')).toBe(o.refused);
      if (!o.refused) expect(r).toContain(`${NAMES.length} addan ${o.found.length} tanesi`);
      expect(r.includes('sızar')).toBe(o.leak);
      expect(r.includes('sahte')).toBe(o.fake.length > 0);
      expect(r.includes(`${o.touches} sorgu`)).toBe(o.touches > 0);
      for (const n of o.refused ? [] : o.missed) expect(r).toContain(n);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = dnsKesifLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('DNS keşfi sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [DNSKESIF_WIDE, DNSKESIF_NARROW] as DnsKesifLayout[])
      for (const lang of LANGS) {
        const s = dnsKesifLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['queries', v.queries],
          ['zone', v.zone],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Sorgular: soru ve cevap yan yana; en kalabalık liste kutuya sığar.
        for (const t of [s.queries, ...Object.values(s.methods)]) if (textWidth(t, fs) > inner(v.queries)) problems.push(`${tag} ${t} sığmaz`);
        const answer = (p: Params, k: number) => {
          const a = outcome(p).queries[k]!.answer;
          return a.kind === 'ip' ? a.ip : a.kind === 'joker' ? s.answers.joker.replace('{ip}', a.ip) : a.kind === 'records' || a.kind === 'names' ? s.answers[a.kind].replace('{n}', String(a.n)) : s.answers[a.kind];
        };
        for (const p of ALL_PARAMS)
          outcome(p).queries.forEach((x, k) => {
            if (textWidth(x.ask, fs - 2) + textWidth(answer(p, k), fs - 2) + 10 > inner(v.queries)) problems.push(`${tag} ${x.ask} cevapla çakışır`);
          });
        const most = Math.max(...ALL_PARAMS.map((p) => outcome(p).queries.length));
        if (rowY(v, v.queries, most) + 4 > v.queries[3]) problems.push(`${tag} sorgular taşar`);
        // Bölge: başlık, sayaç ve yedi kart.
        for (const t of [s.zone]) if (textWidth(t, fs) > inner(v.zone)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of [s.noTouch, s.touches.replace('{q}', '6')]) if (textWidth(t, fs - 2) > inner(v.zone)) problems.push(`${tag} ${t} sığmaz`);
        NAMES.forEach((n, k) => {
          const b = chip(v, k);
          if (textWidth(n, fs - 2) + 12 > b[1] - b[0]) problems.push(`${tag} ${n} karta sığmaz`);
          if (b[3] + 4 > v.zone[3] || b[1] > v.zone[1]) problems.push(`${tag} ${n} kartı bölgeden taşar`);
          if (k > 1 && overlap(b, chip(v, k - 2))) problems.push(`${tag} ${n} kartı çakışır`);
        });
        if (chip(v, 0)[2] < rowY(v, v.zone, 1) + 2) problems.push(`${tag} kartlar sayaca değer`);
        // Sonuç: iki sütun.
        const col = (v.result[1] - v.result[0]) / 2 - v.pad;
        for (const t of [s.summary.replace('{n}', '7').replace('{t}', '7'), s.refused, s.waiting, s.noTouch, s.touches.replace('{q}', '6')]) if (textWidth(t, fs - 1) > col) problems.push(`${tag} ${t} sığmaz`);
        for (const t of [s.leak, s.fake.replace('{n}', '1')]) if (textWidth(t, fs - 1) > col) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.result, 2) + 4 > v.result[3]) problems.push(`${tag} sonuç taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(DNSKESIF_NARROW.height).toBeLessThanOrEqual(290);
  });
});
