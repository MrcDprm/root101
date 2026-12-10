import { createHash, pbkdf2Sync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { parolaLabTexts } from '../src/i18n/parola-deney.ts';
import { chipWidth, PAROLA_PARTS } from '../src/components/sahneler/ParolaSahnesi.tsx';
import {
  ALL_PARAMS,
  bucketOf,
  crack,
  DEFAULTS,
  DENIZ_OPTIONS,
  experiment,
  exponentOf,
  fallen,
  frameAt,
  GUESSES,
  ITERATIONS,
  LESSON_STAGES,
  lesson,
  METHODS,
  PAROLA_NARROW,
  PAROLA_WIDE,
  passwordOf,
  resultAt,
  rowAt,
  rowY,
  SALTS,
  shortValue,
  SPEED,
  storedValue,
  textWidth,
  USERS,
  valueChars,
  type Crack,
  type ParolaLayout,
  type Params,
} from '../src/lib/parola.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const label = (c: Crack) => (c.kind === 'sure' ? c.bucket : c.kind);
const results = (p: Params) => USERS.map((u) => label(crack(p.method, passwordOf(u, p.deniz))));

describe('Parola benzetimi', () => {
  it('Web Crypto değerleri Node crypto ile aynı: SHA-256, tuzlu SHA-256 ve 600.000 turluk PBKDF2', async () => {
    const pw = 'Istanbul2024!';
    const salt = Buffer.from(SALTS.deniz, 'hex');
    expect(await storedValue('duz', 'deniz', pw)).toBe(pw);
    expect(await storedValue('hash', 'deniz', pw)).toBe(createHash('sha256').update(pw).digest('hex'));
    expect(await storedValue('tuz', 'deniz', pw)).toBe(`${SALTS.deniz}$${createHash('sha256').update(Buffer.concat([salt, Buffer.from(pw)])).digest('hex')}`);
    expect(await storedValue('yavas', 'deniz', pw)).toBe(`pbkdf2$600000$${SALTS.deniz}$${pbkdf2Sync(pw, salt, ITERATIONS, 32, 'sha256').toString('hex')}`);
    // Bilinen değer: 123456'nın SHA-256'sı.
    expect(await storedValue('hash', 'ayse', '123456')).toBe('8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92');
  });

  it('tuzsuz hash aynı parolaya aynı değeri verir; tuz bunu bozar', async () => {
    expect(await storedValue('hash', 'ayse', '123456')).toBe(await storedValue('hash', 'mehmet', '123456'));
    expect(await storedValue('tuz', 'ayse', '123456')).not.toBe(await storedValue('tuz', 'mehmet', '123456'));
    expect(new Set(Object.values(SALTS)).size).toBe(USERS.length);
    for (const s of Object.values(SALTS)) expect(s).toMatch(/^[0-9a-f]{32}$/);
  });

  it('elle hesaplanan kırılma süreleri ve aralıklar', () => {
    expect(results(P({}))).toEqual(['acik', 'acik', 'acik', 'acik']);
    expect(results(P({ method: 'hash' }))).toEqual(['tablo', 'tablo', 'tablo', 'tablo']);
    expect(results(P({ method: 'tuz' }))).toEqual(['aninda', 'aninda', 'aninda', 'aninda']);
    expect(results(P({ method: 'yavas' }))).toEqual(['aninda', 'aninda', 'saniyeler', 'saatler']);
    expect(results(P({ method: 'yavas', deniz: 'mavi-kedi-tren-elma' }))[3]).toBe('binlerce-yil');
    expect(results(P({ method: 'hash', deniz: 'mavi-kedi-tren-elma' }))[3]).toBe('gunler');
    expect(results(P({ method: 'yavas', deniz: 'Xq7#pL2!vR9$' }))[3]).toBe('milyonlarca-yil');
    // Dört kelime: 7776 üzeri 4, yaklaşık 3,7 çarpı 10 üzeri 15; yavaş hash ile 5 ile 6 bin yıl arası.
    const years = GUESSES['mavi-kedi-tren-elma']! / SPEED.slow / (365 * 86400);
    expect(years).toBeGreaterThan(5000);
    expect(years).toBeLessThan(6000);
    expect([0.5, 30, 600, 7200, 2 * 86400, 60 * 86400, 10 * 365 * 86400, 1e4 * 365 * 86400, 1e7 * 365 * 86400].map(bucketOf)).toEqual([
      'aninda',
      'saniyeler',
      'dakikalar',
      'saatler',
      'gunler',
      'aylar',
      'yillar',
      'binlerce-yil',
      'milyonlarca-yil',
    ]);
  });

  it('sınırlar: bir yıl düşme eşiği, bin ve milyon yıl aralık sınırı', () => {
    const Y = 365 * 86400;
    const at = (seconds: number): Crack => ({ kind: 'sure', seconds, bucket: bucketOf(seconds) });
    expect(fallen(at(0.99 * Y))).toBe(true);
    expect(fallen(at(1.01 * Y))).toBe(false);
    expect(fallen({ kind: 'acik' })).toBe(true);
    expect(fallen({ kind: 'tablo' })).toBe(true);
    expect([0.99, 1.01, 999, 1001, 0.99e6, 1.01e6].map((y) => bucketOf(y * Y))).toEqual(['aylar', 'yillar', 'yillar', 'binlerce-yil', 'binlerce-yil', 'milyonlarca-yil']);
  });

  it('her parola için yollar sıralıdır: daha iyi yol saldırganın işini hiç kısaltmaz', () => {
    const cost = (c: Crack) => (c.kind === 'acik' ? -2 : c.kind === 'tablo' ? -1 : c.seconds);
    for (const pw of Object.keys(GUESSES)) {
      const costs = METHODS.map((m) => cost(crack(m, pw)));
      for (let i = 1; i < costs.length; i++) expect(costs[i]!).toBeGreaterThanOrEqual(costs[i - 1]!);
    }
    // Daha zor parola, aynı yolda daha uzun sürer.
    const order = ['123456', 'istanbul', 'galatasaray1905', 'Istanbul2024!', 'mavi-kedi-tren-elma', 'Xq7#pL2!vR9$'];
    for (let i = 1; i < order.length; i++) expect(GUESSES[order[i]!]!).toBeGreaterThan(GUESSES[order[i - 1]!]!);
    expect(() => crack('yavas', 'bilinmeyen')).toThrow();
  });

  it('ders adımları anlattıkları sonucu verir', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'duz', 'hash', 'tuz', 'yavas', 'guclu']);
    const at = (id: string) => LESSON_STAGES.find((s) => s.id === id)!.p;
    expect(results(at('tuz')).every((r) => r === 'aninda')).toBe(true);
    expect(results(at('yavas'))).toEqual(['aninda', 'aninda', 'saniyeler', 'saatler']);
    expect(fallen(crack('yavas', passwordOf('deniz', at('guclu').deniz)))).toBe(false);
    expect(new Set(ALL_PARAMS.map((p) => JSON.stringify(p))).size).toBe(METHODS.length * DENIZ_OPTIONS.length);
  });

  it('kısa gösterim sığdığı kadar yazar, tuzu kısaltır', () => {
    const stored = `pbkdf2$600000$${SALTS.ayse}$${'a'.repeat(64)}`;
    const v = shortValue('yavas', stored, 20);
    expect([...v]).toHaveLength(20);
    expect(v.startsWith(`600000$${SALTS.ayse.slice(0, 4)}…$`)).toBe(true);
    expect(v.endsWith('…')).toBe(true);
    expect(shortValue('duz', '123456', 20)).toBe('123456');
    expect(shortValue('tuz', `${SALTS.ayse}$abc`, 40)).toBe(`${SALTS.ayse.slice(0, 6)}…$abc`);
    expect(exponentOf('123456')).toBe(0);
    expect(exponentOf('mavi-kedi-tren-elma')).toBe(15);
  });

  it('zaman çizelgesi: satırlar ve sonuçlar sırayla, adım bitmeden gelir', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    for (let k = 1; k < USERS.length; k++) {
      expect(rowAt(k)).toBeGreaterThan(rowAt(k - 1));
      expect(resultAt(k)).toBeGreaterThan(resultAt(k - 1));
    }
    expect(resultAt(0)).toBeGreaterThan(rowAt(USERS.length - 1));
    expect(resultAt(USERS.length - 1)).toBeLessThan(1);
    for (const stages of [LESSON_STAGES, experiment(DEFAULTS).stages])
      for (let step = 1; step < stages.length; step++) {
        let last = -Infinity;
        for (let i = 0; i <= 20; i++) {
          const fr = frameAt(stages, step - 1 + i / 20 + (i === 0 ? 1e-6 : 0));
          expect(fr.q).toBeGreaterThanOrEqual(last);
          last = fr.q;
        }
        expect(frameAt(stages, step).q).toBe(1);
      }
  });
});

function P(over: Partial<Params>): Params {
  return { ...DEFAULTS, ...over };
}

describe('Parola dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/guvenlik/14-guvenlik-temelleri/parola-saklama/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; cozumluSoru: { adimlar: string[] }; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of PAROLA_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('çözümlü sorunun sayıları: 26 üzeri 8, 5 saniye, 116 gün, 1 gün', () => {
    const half = 26 ** 8 / 2;
    expect(Math.round(half / SPEED.fast)).toBe(5);
    expect(Math.round(1e11 / SPEED.slow / 86400)).toBe(116);
    expect(Math.round(1e11 / SPEED.slow / 86400 / 100)).toBe(1);
    for (const text of [tr, en]) {
      const s = front(text).cozumluSoru.adimlar;
      expect(s[1]).toContain('5');
      expect(s[2]).toContain('116');
    }
  });

  it('adım metinleri benzetimin aralıklarını söyler', () => {
    expect(front(tr).adimlar.yavas!.metin).toContain('saniyeler');
    expect(front(tr).adimlar.yavas!.metin).toContain('saatler');
    expect(front(tr).adimlar.guclu!.metin).toContain('binlerce yıl');
    expect(front(en).adimlar.guclu!.metin).toContain('thousands of years');
    expect(front(tr).adimlar.yavas!.metin).toContain(`${ITERATIONS.toLocaleString('tr-TR')}`);
  });

  it('sorularda doğru cevap: aynı parola, hazır tablo, yine anında, geri açılır', () => {
    expect(label(crack('yavas', '123456'))).toBe('aninda');
    for (const [text, answers] of [
      [tr, ['parolası aynıdır', 'Hazır tablo', 'yine anında', 'geri açılır']],
      [en, ['same password', 'Ready tables', 'still found at once', 'decrypted']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Parola deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = parolaLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['methods', 'people', 'speeds', 'results', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(keysOf(b.controls.rows)).toEqual(keysOf(a.controls.rows));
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
          const s = parolaLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(parolaLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('aralık metinleri ve sahne etiketleri aralığın adını söyler', () => {
    const stems = {
      tr: { aninda: 'anında', saniyeler: 'saniye', dakikalar: 'dakika', saatler: 'saat', gunler: 'gün', aylar: 'ay', yillar: 'yıl', 'binlerce-yil': 'binlerce yıl', 'milyonlarca-yil': 'milyonlarca yıl' },
      en: { aninda: 'once', saniyeler: 'second', dakikalar: 'minute', saatler: 'hour', gunler: 'day', aylar: 'month', yillar: 'year', 'binlerce-yil': 'thousands of years', 'milyonlarca-yil': 'millions of y' },
    } as const;
    for (const lang of LANGS) {
      const s = parolaLabTexts[lang];
      for (const [b, stem] of Object.entries(stems[lang])) {
        expect(s.names[`b-${b}` as keyof typeof s.names].toLocaleLowerCase(lang), `${lang} ${b}`).toContain(stem);
        if (!b.endsWith('-yil') || lang === 'tr') expect(s.scene.results[b as keyof typeof s.scene.results].toLocaleLowerCase(lang), `${lang} ${b}`).toContain(stem);
      }
    }
  });

  it('metin saldırganın sonucunu ve düşen parola sayısını söyler', () => {
    const s = parolaLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const [kept, attack] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(kept).toContain(`Deniz'in parolası ${p.deniz}.`);
      for (const u of USERS) {
        const c = crack(p.method, passwordOf(u, p.deniz));
        const g = s.names[`g-${u}`];
        expect(attack).toContain(c.kind === 'acik' ? `${g} parolası açıkta` : c.kind === 'tablo' ? `${g} parolası hazır tabloda` : `${g} parolası ${s.names[`b-${c.bucket}`]} kırılır`);
      }
      const down = USERS.filter((u) => fallen(crack(p.method, passwordOf(u, p.deniz)))).length;
      expect(attack).toContain(down === 4 ? 'dördü de' : `Dört parolanın ${down} tanesi`);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = parolaLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Parola sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));

  it('kutular birbirine değmez; her yazı kutusuna sığar ve satırlar kutunun içinde kalır', () => {
    const problems: string[] = [];
    for (const v of [PAROLA_WIDE, PAROLA_NARROW] as ParolaLayout[])
      for (const lang of LANGS) {
        const s = parolaLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const narrow = v.width < 500;
        const [chx, chy, chh, chg] = v.chips;
        const chipsW = METHODS.reduce((a, m) => a + chipWidth(s.methods[m], v), 0) + 3 * chg;
        const asBox = (name: string, b: readonly [number, number, number, number]): Box => ({ name, x: b[0], y: b[2], w: b[1] - b[0], h: b[3] - b[2] });
        const boxes: Box[] = [
          { name: 'yöntem düğmeleri', x: chx - 2, y: chy - 2, w: chipsW + 4, h: chh + 4 },
          asBox('veritabanı', v.db),
          asBox('saldırgan', v.attacker),
          asBox('kart', v.card),
          { name: 'alt satır', x: chx, y: v.footY - fs, w: textWidth(longest(Object.values(s.foot)), fs - 1), h: fs },
        ];
        for (const b of boxes) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${tag} ${b.name} dışarıda`);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]!, boxes[j]!)) problems.push(`${tag} ${boxes[i]!.name} ile ${boxes[j]!.name}`);

        // Veritabanı: başlık ve Sızdı etiketi, sütun adları, kullanıcı adları sütuna sığar; son satır kutuda.
        const dbInner = v.db[1] - v.db[0] - 2 * v.pad;
        if (textWidth(s.db, fs) + 8 + textWidth(s.leaked, fs - 2) + 12 > dbInner) problems.push(`${tag} veritabanı başlığı`);
        if (Math.max(...Object.values(s.people).map((x) => textWidth(x, fs - 1)), textWidth(s.userCol, fs - 2)) + 6 > v.userCol) problems.push(`${tag} kullanıcı sütunu`);
        if (rowY(v, v.db, 5) + 6 > v.db[3]) problems.push(`${tag} veritabanının son satırı taşar`);
        if (valueChars(v) < 18) problems.push(`${tag} değer sütunu çok dar`);
        // Saldırgan: başlık, hız ve her satırda ad ile sonuç.
        const aInner = v.attacker[1] - v.attacker[0] - 2 * v.pad;
        for (const t of [...Object.values(s.speeds), s.idle]) if (textWidth(t, fs - 2) > aInner) problems.push(`${tag} ${t} sığmaz`);
        const name = Math.max(...Object.values(s.people).map((x) => textWidth(x, fs - 1)));
        for (const r of Object.values(s.results)) if (name + 6 + textWidth(r, fs - 1) > aInner) problems.push(`${tag} ${r} sığmaz`);
        if (textWidth(s.attacker, fs) > aInner) problems.push(`${tag} saldırgan başlığı`);
        // Kart: etiket ve en uzun parola, deneme satırı, çubuk ve altındaki yazılar kartta.
        const cInner = v.card[1] - v.card[0] - 2 * v.pad;
        const pw = Math.max(...DENIZ_OPTIONS.map((x) => textWidth(x, fs)));
        if (textWidth(s.card, fs - 1) + 6 + pw > cInner) problems.push(`${tag} kart parolası sığmaz`);
        if (textWidth(s.guesses, fs - 1) + 1 + textWidth('24', fs - 3) > cInner) problems.push(`${tag} deneme satırı`);
        const step = fs + (narrow ? 4 : 10);
        const barY = v.card[2] + v.pad + fs + step + (narrow ? 7 : 10);
        if (barY + (narrow ? 7 : 10) + fs - 1 + 3 > v.card[3]) problems.push(`${tag} kartın altı taşar`);
      }
    expect(problems).toEqual([]);
    expect(PAROLA_NARROW.height).toBeLessThanOrEqual(290);
  });
});
