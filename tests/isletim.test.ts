import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { isletimLabTexts } from '../src/i18n/isletim-deney.ts';
import { ISLETIM_PARTS } from '../src/components/sahneler/IsletimSahnesi.tsx';
import {
  ALL_PARAMS,
  APPS,
  cell,
  chipBox,
  experiment,
  frameAt,
  HARDWARE,
  ISLETIM_NARROW,
  ISLETIM_WIDE,
  LESSON_STAGES,
  lesson,
  MANAGERS,
  neighbor,
  REQUESTS,
  result,
  ROUTE,
  textWidth,
  TONE,
  visible,
  type IsletimLayout,
  type Params,
} from '../src/lib/isletim.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const P = (over: Partial<Params>): Params => ({ app: 'editor', req: 'kaydet', os: true, ...over });

describe('İşletim sistemi benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(result(P({}))).toBe('yapildi');
    expect(result(P({ req: 'komsu' }))).toBe('engellendi');
    expect(result(P({ req: 'komsu', os: false }))).toBe('sizdi');
    expect(result(P({ req: 'islemci' }))).toBe('paylasildi');
    expect(result(P({ req: 'islemci', os: false }))).toBe('tekel');
    expect(result(P({ req: 'cal', os: false }))).toBe('dogrudan');
    expect(neighbor('tarayici')).toBe('muzik');
    expect(neighbor('editor')).toBe('tarayici');
  });

  it('her ayarda: işletim sistemi varken sonuç iyidir, yokken değildir; komşu hep başka bir uygulamadır', () => {
    for (const p of ALL_PARAMS) {
      expect(TONE[result(p)] === 'iyi').toBe(p.os);
      expect(neighbor(p.app)).not.toBe(p.app);
      // Uygulamanın kendisi sonucu değiştirmez; sonuç isteğe ve işletim sistemine bağlıdır.
      expect(result({ ...p, app: 'tarayici' })).toBe(result(p));
    }
    expect(new Set(ALL_PARAMS.map((p) => JSON.stringify(p))).size).toBe(APPS.length * REQUESTS.length * 2);
  });

  it('her istek doğru parçadan doğru donanıma iner; parça ve donanım aynı sütundadır', () => {
    expect(ROUTE.kaydet).toEqual({ manager: 'dosya', hw: 'disk' });
    expect(ROUTE.cal).toEqual({ manager: 'surucu', hw: 'ses' });
    expect(ROUTE.islemci).toEqual({ manager: 'zamanlayici', hw: 'cpu' });
    for (const r of REQUESTS) expect(MANAGERS.indexOf(ROUTE[r].manager)).toBe(HARDWARE.indexOf(ROUTE[r].hw));
  });

  it('ders adımları anlattıkları sonucu verir', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'soyutlama', 'aygit', 'paylasim', 'koruma', 'isletimsiz', 'tekel']);
    const at = (id: string) => result(LESSON_STAGES.find((s) => s.id === id)!.p);
    expect(at('soyutlama')).toBe('yapildi');
    expect(at('paylasim')).toBe('paylasildi');
    expect(at('koruma')).toBe('engellendi');
    expect(at('isletimsiz')).toBe('sizdi');
    expect(at('tekel')).toBe('tekel');
  });

  it('adımın içindeki sıra: paket önce parçaya, sonra donanıma; sonra donanımda iz ve sonuç', () => {
    expect(visible('bos', true, 1)).toEqual({ leg1: null, leg2: null, direct: null, manager: false, hw: false, result: false });
    for (const os of [true, false]) {
      let seen = 0;
      for (let i = 0; i <= 100; i++) {
        const v = visible('istek', os, i / 100);
        const n = Number(v.manager) + Number(v.hw) + Number(v.result);
        expect(n).toBeGreaterThanOrEqual(seen);
        seen = n;
        if (v.result) expect(v.hw).toBe(true);
        // Paket yoldayken donanımda iz yoktur; aynı anda en çok bir paket görünür.
        const packets = [v.leg1, v.leg2, v.direct].filter((x) => x !== null);
        expect(packets.length).toBeLessThanOrEqual(1);
        if (packets.length) expect(v.hw).toBe(false);
        if (!os) expect([v.leg1, v.leg2, v.manager]).toEqual([null, null, false]);
        if (os) expect(v.direct).toBeNull();
      }
      expect(visible('istek', os, 1)).toMatchObject({ hw: true, result: true, manager: os });
    }
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment(P({})).stages]) {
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

describe('İşletim sistemi dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/08-isletim-sistemine-giris/isletim-sistemi-nedir/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of ISLETIM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinleri benzetimin sonucunu söyler', () => {
    const t = front(tr).adimlar;
    const e = front(en).adimlar;
    expect(t.koruma!.metin).toContain('durdurur');
    expect(e.koruma!.metin).toContain('stops the request');
    expect(t.isletimsiz!.metin).toContain('belleği okunur');
    expect(e.isletimsiz!.metin).toContain('memory of the music player is read');
    expect(t.tekel!.metin).toContain('bırakmaz');
    expect(e.tekel!.metin).toContain('keeps it');
  });

  it('sorularda doğru cevap: dosya sistemi, işlemciyi bırakmaz, sayfa tasarımı, durdurur', () => {
    expect(result(P({ req: 'islemci', os: false }))).toBe('tekel');
    expect(result(P({ app: 'tarayici', req: 'komsu' }))).toBe('engellendi');
    for (const [text, answers] of [
      [tr, ['Dosya sistemi', 'bırakmaz', 'web sayfası', 'durdurur']],
      [en, ['file system', 'keeps it', 'web page', 'stops the request']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('İşletim sistemi deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = isletimLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['apps', 'requests', 'managers', 'hardware', 'results'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['jobs', 'parts', 'examples'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = isletimLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          // İngilizcede ad cümle ortasında büyük harfle başlamaz.
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out) || /[a-z,;] The\b/.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(isletimLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = isletimLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [h, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(h.includes('işletim sistemi yok')).toBe(!p.os);
      expect(r).toContain(s.names[p.app]);
      const res = result(p);
      if (res === 'engellendi') expect(r).toContain('engellendi');
      if (res === 'sizdi') expect(r).toContain(`${s.names[`n-${neighbor(p.app)}`]} uygulamasının belleği okundu`);
      if (res === 'tekel') expect(r).toContain('bekler');
      if (res === 'paylasildi') expect(r).toContain('sırayla');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = isletimLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('İşletim sistemi sahnesi', () => {
  it('kutular sahnede ve üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    for (const v of [ISLETIM_WIDE, ISLETIM_NARROW] as IsletimLayout[])
      for (const lang of LANGS) {
        const s = isletimLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const pad = v.width < 500 ? 6 : 10;
        for (const b of [v.apps, v.os, v.hw]) if (b[0] < 0 || b[2] < 0 || b[1] > v.width || b[3] > v.height) problems.push(`${tag} kutu dışarıda`);
        // Sıralar arasında paketin yol alacağı boşluk var.
        if (v.os[2] - v.apps[3] < 24 || v.hw[2] - v.os[3] < 24) problems.push(`${tag} sıralar arası dar`);
        if (v.footY - fs < v.hw[3] + 2 || v.footY > v.height - 2) problems.push(`${tag} alt satır`);
        const footW = Math.max(textWidth(s.idle, fs - 1), ...Object.values(s.results).map((r) => textWidth(s.result.replace('{r}', r), fs - 1)));
        if (v.apps[0] + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);

        // Uygulama kutusu: işaret ve ad, altında istek.
        const [a0, a1] = cell(v.apps, APPS.length, 0, v.gap);
        const appInner = a1 - a0 - 2 * pad;
        for (const a of APPS) if (textWidth(s.apps[a], fs) > appInner) problems.push(`${tag} ${s.apps[a]} sığmaz`);
        for (const r of REQUESTS) {
          const t = s.requests[r];
          if (textWidth(t, fs - 2) > appInner) problems.push(`${tag} ${t} sığmaz`);
        }
        // İstek başlık çubuğunun altında kalır.
        const barH = fs + (v.width < 500 ? 8 : 12);
        if (v.apps[3] - pad - (fs - 2) < v.apps[2] + barH + 2) problems.push(`${tag} istek başlığa değer`);

        // Bant: başlık ve parça kutuları.
        if (textWidth(s.os, fs) + 2 * pad > v.os[1] - v.os[0] || textWidth(s.noOs, fs) + 2 * pad > v.os[1] - v.os[0]) problems.push(`${tag} bant başlığı`);
        MANAGERS.forEach((m, k) => {
          const b = chipBox(v, k);
          if (textWidth(s.managers[m], fs - 1) + 8 > b[1] - b[0]) problems.push(`${tag} ${s.managers[m]} sığmaz`);
          if (b[2] < v.os[2] + pad + fs + 2) problems.push(`${tag} parça başlığa değer`);
        });

        // Donanım: ad üstte, iz altta, ikisi çakışmaz.
        const [h0, h1] = cell(v.hw, HARDWARE.length, 0, v.gap);
        for (const h of HARDWARE) if (textWidth(s.hardware[h], fs) > h1 - h0 - 2 * pad) problems.push(`${tag} ${s.hardware[h]} sığmaz`);
        const markH = v.width < 500 ? 18 : 30;
        const markY = v.hw[3] - pad - markH;
        // RAM'deki sızma oku izin bir boyu kadar yukarı çıkar; adın altında kalır.
        if (markY - markH < v.hw[2] + pad + fs + 2) problems.push(`${tag} iz ada değer`);
      }
    expect(problems).toEqual([]);
    expect(ISLETIM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
