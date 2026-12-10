import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { ucluLabTexts } from '../src/i18n/uclu-deney.ts';
import { UCLU_PARTS } from '../src/components/sahneler/UcluSahnesi.tsx';
import {
  ALL_PARAMS,
  ATTACKS,
  DEFENSES,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  normalize,
  outcome,
  PILLARS,
  textWidth,
  UCLU_NARROW,
  UCLU_WIDE,
  type Defense,
  type Params,
  type PillarState,
  type UcluLayout,
} from '../src/lib/uclu.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const P = (attack: Params['attack'], ...defenses: Defense[]): Params => ({ attack, defenses });
const states = (p: Params) => PILLARS.map((x) => outcome(p).pillars[x]);

describe('Üç ilkenin benzetimi', () => {
  it('elle çıkarılan durumlar: her saldırı kendi ilkesini bozar, yalnız kendi önlemi korur', () => {
    // Sıra: gizlilik, bütünlük, erişilebilirlik.
    const cases: [Params, PillarState[], string, string][] = [
      [P('yok'), ['saglam', 'saglam', 'saglam'], 'dogru', 'yok'],
      [P('dinleme'), ['bozuldu', 'saglam', 'saglam'], 'dogru', 'acik'],
      [P('dinleme', 'sifreleme'), ['korundu', 'saglam', 'saglam'], 'dogru', 'sifreli'],
      [P('dinleme', 'mac', 'yedek'), ['bozuldu', 'saglam', 'saglam'], 'dogru', 'acik'],
      [P('degistirme'), ['bozuldu', 'bozuldu', 'saglam'], 'degismis', 'acik'],
      [P('degistirme', 'sifreleme'), ['korundu', 'bozuldu', 'saglam'], 'degismis', 'sifreli'],
      [P('degistirme', 'mac'), ['bozuldu', 'korundu', 'saglam'], 'reddedildi', 'acik'],
      [P('degistirme', 'sifreleme', 'mac'), ['korundu', 'korundu', 'saglam'], 'reddedildi', 'sifreli'],
      [P('degistirme', 'yedek'), ['bozuldu', 'bozuldu', 'saglam'], 'degismis', 'acik'],
      [P('engelleme'), ['saglam', 'saglam', 'bozuldu'], 'ulasmadi', 'yok'],
      [P('engelleme', 'sifreleme', 'mac'), ['saglam', 'saglam', 'bozuldu'], 'ulasmadi', 'yok'],
      [P('engelleme', 'yedek'), ['saglam', 'saglam', 'korundu'], 'dogru', 'yok'],
    ];
    for (const [p, pillars, received, seen] of cases) {
      const o = outcome(p);
      expect(states(p), JSON.stringify(p)).toEqual(pillars);
      expect(o.received, JSON.stringify(p)).toBe(received);
      expect(o.seen, JSON.stringify(p)).toBe(seen);
    }
    expect(outcome(P('engelleme')).server).toBe('dusmus');
    expect(outcome(P('engelleme', 'yedek')).server).toBe('yedek');
    expect(outcome(P('dinleme')).server).toBe('normal');
  });

  it('önlem eklemek hiçbir ilkeyi kötüleştirmez; saldırı yokken önlemler bir şey değiştirmez', () => {
    const worse = (a: PillarState, b: PillarState) => (a === 'korundu' || a === 'saglam') && b === 'bozuldu';
    for (const p of ALL_PARAMS)
      for (const d of DEFENSES) {
        if (p.defenses.includes(d)) continue;
        const before = states(p);
        const after = states({ attack: p.attack, defenses: [...p.defenses, d] });
        before.forEach((s, i) => expect(worse(s, after[i]!), `${JSON.stringify(p)} + ${d}`).toBe(false));
      }
    for (const p of ALL_PARAMS.filter((x) => x.attack === 'yok')) expect(states(p)).toEqual(['saglam', 'saglam', 'saglam']);
  });

  it('deneyin bütün ayarları: dört saldırı ve önlemlerin sekiz birleşimi, her biri bir kez', () => {
    expect(ALL_PARAMS).toHaveLength(ATTACKS.length * 8);
    expect(new Set(ALL_PARAMS.map((p) => `${p.attack}:${p.defenses.join()}`)).size).toBe(ALL_PARAMS.length);
    expect(normalize(['yedek', 'sifreleme'])).toEqual(['sifreleme', 'yedek']);
    expect(experiment(P('dinleme', 'yedek', 'sifreleme')).p.defenses).toEqual(['sifreleme', 'yedek']);
  });

  it('ders: önce üç saldırı önlemsiz, sonra önlemler birer birer eklenir', () => {
    const at = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'dinleme', 'degistirme', 'engelleme', 'sifreleme', 'butunluk-kodu', 'yedek']);
    expect(states(at('dinleme'))).toEqual(['bozuldu', 'saglam', 'saglam']);
    expect(states(at('degistirme'))).toEqual(['bozuldu', 'bozuldu', 'saglam']);
    expect(states(at('engelleme'))).toEqual(['saglam', 'saglam', 'bozuldu']);
    expect(states(at('sifreleme'))).toEqual(['korundu', 'saglam', 'saglam']);
    expect(states(at('butunluk-kodu'))).toEqual(['korundu', 'korundu', 'saglam']);
    expect(states(at('yedek'))).toEqual(['saglam', 'saglam', 'korundu']);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda varır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, ...ALL_PARAMS.map((p) => experiment(p).stages)]) {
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

describe('Üç ilke dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/guvenlik/14-guvenlik-temelleri/gizlilik-butunluk-erisilebilirlik/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of UCLU_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('her adımın metni benzetimin sonucunu söyler', () => {
    const expected = {
      tr: {
        kurulum: ['5 mg'],
        dinleme: ['5 mg', 'gizlilik bozuldu'],
        degistirme: ['8 mg', 'bütünlük bozuldu', 'gizlilik de bozuldu'],
        engelleme: ['yanıt gelmez', 'erişilebilirlik bozuldu'],
        sifreleme: ['Gizlilik korundu'],
        'butunluk-kodu': ['okunmadan 8 mg', 'kaydı reddeder'],
        yedek: ['Erişilebilirlik korundu'],
      },
      en: {
        kurulum: ['5 mg'],
        dinleme: ['5 mg', 'confidentiality is broken'],
        degistirme: ['8 mg', 'integrity is broken', 'confidentiality is broken too'],
        engelleme: ['no reply', 'availability is broken'],
        sifreleme: ['Confidentiality is protected'],
        'butunluk-kodu': ['made 8 mg without being read', 'rejects the record'],
        yedek: ['Availability is protected'],
      },
    } as const;
    // Metindeki sonuçlar benzetimle aynı: değiştirmede doz 8 mg olur, şifreli kayıtta da; şifresiz kaydı saldırgan okur.
    expect(outcome(P('degistirme')).received).toBe('degismis');
    expect(outcome(P('degistirme', 'sifreleme')).received).toBe('degismis');
    expect(outcome(P('degistirme', 'sifreleme', 'mac')).received).toBe('reddedildi');
    for (const [text, lang] of [
      [tr, 'tr'],
      [en, 'en'],
    ] as const) {
      const steps = front(text).adimlar;
      for (const [id, values] of Object.entries(expected[lang])) for (const v of values) expect(steps[id]?.metin, `${lang} ${id} ${v}`).toContain(v);
    }
  });

  it('sorularda doğru cevap benzetimle aynı', () => {
    for (const [text, answers] of [
      [tr, ['Gizlilik', 'Doz değişmiş olarak ulaşır', 'Erişilebilirlik', 'Bütünlük kodu']],
      [en, ['Confidentiality', 'The dose arrives changed', 'Availability', 'An integrity code']],
    ] as const) {
      const qs = front(text).sorular;
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
    // İkinci soru: şifreli ama kodsuz kayıt değişince doz değişmiş gelir.
    expect(outcome(P('degistirme', 'sifreleme')).received).toBe('degismis');
  });

  it('doktorun aldığı kayıt bütünlük sonucuyla çelişmez', () => {
    // Bütünlük bozulduysa doktor değişmiş kaydı fark etmeden alır; korunduysa kaydı reddeder; sağlamsa değişmemiş
    // bir kayıt gelir ya da hiç gelmez.
    const expected: Record<PillarState, readonly string[]> = { bozuldu: ['degismis'], korundu: ['reddedildi'], saglam: ['dogru', 'ulasmadi'] };
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect(expected[o.pillars.butunluk], JSON.stringify(p)).toContain(o.received);
    }
  });
});

describe('Üç ilke deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = ucluLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    for (const k of ['attacks', 'pillars', 'states', 'received', 'seen', 'defenses', 'result'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['attacks', 'defenseNames', 'states', 'cols'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(a.controls.attacks)).toEqual([...ATTACKS].sort());
    expect(keysOf(a.controls.defenseNames)).toEqual([...DEFENSES].sort());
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
          const s = ucluLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(ucluLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('sonuç adımı her ilkenin durumunu söyler, bozulanlar önce gelir', () => {
    const s = ucluLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const [, result] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      for (const x of PILLARS) expect(result).toContain(s.steps[`${x}-${o.pillars[x]}`]);
      const firstBroken = PILLARS.filter((x) => o.pillars[x] === 'bozuldu').map((x) => result.indexOf(s.steps[`${x}-bozuldu`]));
      const others = PILLARS.filter((x) => o.pillars[x] !== 'bozuldu').map((x) => result.indexOf(s.steps[`${x}-${o.pillars[x]}`]));
      for (const a of firstBroken) for (const b of others) expect(a).toBeLessThan(b);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = ucluLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Üç ilke sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));
  const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));

  it('başlık, ilkeler, doktor, sunucu, saldırgan, önlemler ve sonuç birbirine değmez; yazılar kutularına sığar', () => {
    const problems: string[] = [];
    for (const v of [UCLU_WIDE, UCLU_NARROW] as UcluLayout[])
      for (const lang of LANGS) {
        const s = ucluLabTexts[lang].scene;
        const fs = v.font;
        const narrow = v.width < 500;
        const rowW = v.width - 2 * v.labelX;
        const cardW = (rowW - 16) / 3;
        const [ax0, ax1, ay0, ay1] = v.attacker;
        const headL = textWidth(s.title, fs);
        const headR = textWidth(longest([s.noAttack, ...Object.values(s.attacks).map((a) => s.attack.replace('{a}', a))]), fs - 1);
        const result = longest(Object.values(s.result));
        const boxes: Box[] = [
          { name: 'başlık', x: v.labelX, y: v.headY - fs, w: headL, h: fs },
          { name: 'saldırı', x: v.width - v.labelX - headR, y: v.headY - fs, w: headR, h: fs },
          { name: 'ilkeler', x: v.labelX, y: v.pillars[0], w: rowW, h: v.pillars[1] - v.pillars[0] },
          { name: 'doktor', x: v.doctor[0], y: v.boxes[0], w: v.doctor[1] - v.doctor[0], h: v.boxes[1] - v.boxes[0] },
          { name: 'sunucu', x: v.server[0], y: v.boxes[0], w: v.server[1] - v.server[0], h: v.boxes[1] - v.boxes[0] },
          { name: 'saldırgan', x: ax0, y: ay0, w: ax1 - ax0, h: ay1 - ay0 },
          { name: 'önlemler', x: v.labelX, y: v.defenses[0], w: rowW, h: v.defenses[1] - v.defenses[0] },
          { name: 'sonuç', x: (v.width - textWidth(result, fs)) / 2, y: v.resultY - fs, w: textWidth(result, fs), h: fs },
        ];
        for (const b of boxes) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${lang} ${v.width} ${b.name} dışarıda`);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]!, boxes[j]!)) problems.push(`${lang} ${v.width} ${boxes[i]!.name} ile ${boxes[j]!.name}`);
        const fits = (name: string, text: string, font: number, width: number) => {
          if (textWidth(text, font) > width) problems.push(`${lang} ${v.width} ${name}: ${text} sığmaz`);
        };
        for (const x of Object.values(s.pillars)) fits('ilke', x, fs, cardW - 16);
        for (const x of Object.values(s.states)) fits('ilke durumu', x, fs - 1, cardW - 16);
        for (const x of Object.values(s.defenses)) fits('önlem', x, fs - 1, cardW - 16);
        for (const x of [s.on, s.off]) fits('önlem durumu', x, fs - 2, cardW - 16);
        // Kutuların adı fs, satırları fs - 1 boyutundadır; UcluSahnesi.tsx ile aynı.
        for (const [box, x0, x1, name, rows] of [
          ['doktor', v.doctor[0], v.doctor[1], s.doctor, [s.patient, s.waiting, ...Object.values(s.received)]],
          ['sunucu', v.server[0], v.server[1], s.server, [s.patient, s.dose, s.serverDown, s.serverBackup]],
          ['saldırgan', ax0, ax1, s.attacker, flat(s.seen)],
        ] as const) {
          fits(box, name, fs, x1 - x0 - 16);
          for (const x of rows) fits(box, x, fs - 1, x1 - x0 - 16);
        }
        // Kayıt kutucuğu hattın iki ucu arasında kayar; yazısı kutucuğa sığar.
        const pw = narrow ? 40 : 50;
        if (pw + 8 > v.server[0] - v.doctor[1]) problems.push(`${lang} ${v.width} hat kısa`);
        for (const x of [s.packetPlain, s.packetChanged, s.packetCipher, s.packetCipherChanged]) fits('kayıt', x, fs - 2, pw - 6);
        // Hat ve kayıt kutucuğu, altındaki MAC yazısıyla birlikte saldırganın üstünde kalır; kutuların içinde üç satır sığar.
        const ph = narrow ? 16 : 20;
        if (v.lineY + ph / 2 + fs > ay0) problems.push(`${lang} ${v.width} kayıt saldırgana değer`);
        if (v.lineY <= v.boxes[0] || v.lineY >= v.boxes[1]) problems.push(`${lang} ${v.width} hat kutuların hizasında değil`);
        const lineH = fs + (narrow ? 3 : 6);
        if (v.boxes[0] + fs + 6 + 3 * lineH + (narrow ? 2 : 6) > v.boxes[1] - 4) problems.push(`${lang} ${v.width} sunucu kutusu kısa`);
        if (ay0 + fs + 6 + lineH + (narrow ? 2 : 6) > ay1 - 4) problems.push(`${lang} ${v.width} saldırgan kutusu kısa`);
      }
    expect(problems).toEqual([]);
    expect(UCLU_NARROW.height).toBeLessThanOrEqual(290);
  });
});
