import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderText } from '../src/lib/deney.ts';
import { haberLabTexts } from '../src/i18n/haberlesme-deney.ts';
import {
  arrowOf,
  BOXES,
  boxRect,
  BURST,
  cableOf,
  cellWidth,
  checkMessage,
  experiment,
  frameAt,
  HABER_NARROW,
  HABER_WIDE,
  LEVEL,
  lesson,
  LESSON_STEPS,
  MAX_CHARS,
  MESSAGE_ERRORS,
  MID,
  NOISE_AMP,
  NOISES,
  PLOT_V,
  receivedText,
  receiverLines,
  ROW_LABELS,
  senderLines,
  SUB,
  textWidth,
  transmit,
  voltY,
  xxdLine,
  type HaberParams,
} from '../src/lib/haberlesme.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const ALNUM = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'];
// Bütün tek karakterli mesajlar ve iki karakterlilerin bir kısmı, artı birkaç dört karakterli mesaj.
const MESSAGES = [...ALNUM, ...ALNUM.flatMap((a, i) => (i % 3 === 0 ? ALNUM.map((b) => a + b) : [])), 'Root', 'Hi42', 'zzzz', '0000'];

describe('Haberleşme modeli kodlaması', () => {
  it('OK mesajı ASCII ile 16 bit olur, en anlamlı bit önce', () => {
    const tx = transmit({ message: 'OK', noise: 'yok' });
    expect(tx.codes).toEqual([0x4f, 0x4b]);
    expect(tx.bits.join('')).toBe('0100111101001011');
  });

  it('terminal satırı xxd -b çıktısıyla aynı: karakter sütunu 66. konumda, yazdırılamayan bayt nokta', () => {
    // Git Bash'teki xxd ile alınan çıktılar.
    expect(xxdLine([0x4f, 0x4b])).toBe(`00000000: 01001111 01001011${' '.repeat(38)}OK`);
    expect(xxdLine([0x48, 0x69, 0x34, 0x32])).toBe(`00000000: 01001000 01101001 00110100 00110010${' '.repeat(20)}Hi42`);
    expect(xxdLine([0x7f, 0x01, 0x4a])).toBe(`00000000: 01111111 00000001 01001010${' '.repeat(29)}..J`);
  });

  it('mesaj denetimi: boş, uzun, ASCII dışı ve harf ya da rakam olmayan karakter', () => {
    expect(checkMessage('')).toEqual({ ok: false, code: 'bos' });
    expect(checkMessage('Hello')).toEqual({ ok: false, code: 'uzun' });
    expect(checkMessage('Hiş')).toEqual({ ok: false, code: 'ascii', char: 'ş' });
    expect(checkMessage('a-b')).toEqual({ ok: false, code: 'harf', char: '-' });
    expect(checkMessage('a b')).toEqual({ ok: false, code: 'harf', char: ' ' });
    expect(checkMessage('Hi42')).toEqual({ ok: true });
    expect('Hi42'.length).toBe(MAX_CHARS);
  });
});

describe('Haberleşme modeli kanalı', () => {
  const all = (noise: HaberParams['noise']) => MESSAGES.map((message) => transmit({ message, noise }));

  it('gürültüsüz kanalda alıcı tam +5 V ve -5 V ölçer', () => {
    for (const tx of all('yok')) expect(tx.samples.every((s, k) => s === (tx.bits[Math.floor(k / SUB)] === 1 ? LEVEL : -LEVEL))).toBe(true);
  });

  it('zayıf gürültü hiçbir mesajda bir biti eşiğin öbür yanına geçiremez', () => {
    const bad = all('zayif').filter((tx) => tx.errors.length > 0 || receivedText(tx) !== tx.params.message);
    expect(bad.map((tx) => tx.params.message)).toEqual([]);
    for (const tx of all('zayif')) expect(tx.samples.every((s) => Math.abs(s) >= LEVEL - NOISE_AMP.zayif - 0.01)).toBe(true);
  });

  it('parazit her mesajda yalnız son biti bozar; geri kalan sinyal zayıf gürültüyle aynı', () => {
    for (const message of MESSAGES) {
      const p = transmit({ message, noise: 'parazit' });
      const z = transmit({ message, noise: 'zayif' });
      const last = p.bits.length - 1;
      expect(p.errors).toEqual([last]);
      expect(p.burst).toBe(last);
      p.samples.forEach((s, k) => {
        const hit = Math.floor(k / SUB) === last && Math.abs((k % SUB) - MID) <= 2;
        expect(s).toBeCloseTo(hit ? (z.samples[k] as number) - Math.sign(z.samples[k] as number) * BURST : (z.samples[k] as number), 2);
      });
    }
  });

  it('güçlü gürültüde okunan bit ölçümün eşiğe göre yerinden gelir; bazı mesajlar bozulur', () => {
    const txs = all('guclu');
    for (const tx of txs) {
      tx.received.forEach((b, i) => expect(b).toBe((tx.measured[i] as number) > 0 ? 1 : 0));
      expect(tx.errors).toEqual(tx.bits.flatMap((b, i) => (tx.received[i] !== b ? [i] : [])));
      expect(tx.samples.every((s, k) => Math.abs(s - (tx.bits[Math.floor(k / SUB)] === 1 ? LEVEL : -LEVEL)) <= NOISE_AMP.guclu + 0.01)).toBe(true);
    }
    expect(txs.filter((tx) => tx.errors.length > 0).length).toBeGreaterThan(txs.length / 2);
  });

  it('aynı ayar her seferinde aynı sinyali verir; çizim aralığını aşan ölçüm yok', () => {
    for (const noise of NOISES) {
      expect(transmit({ message: 'Hi', noise })).toEqual(transmit({ message: 'Hi', noise }));
      for (const tx of all(noise)) expect(tx.samples.every((s) => Math.abs(s) <= PLOT_V)).toBe(true);
    }
  });
});

describe('Haberleşme modeli dersi', () => {
  const { run, timeline } = lesson();
  const tr = readFileSync(fileURLToPath(new URL('../icerik/ag/01-temeller/haberlesme-modeli/tr.mdx', import.meta.url)), 'utf-8');
  const en = readFileSync(fileURLToPath(new URL('../icerik/ag/01-temeller/haberlesme-modeli/en.mdx', import.meta.url)), 'utf-8');

  it('sekiz adım; ilk gönderim hatasız OK, parazitli gönderim 16. biti bozar ve OJ olur', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual([...LESSON_STEPS]);
    expect(receivedText(run.txs[0]!)).toBe('OK');
    expect(run.txs[0]!.errors).toEqual([]);
    expect(receivedText(run.txs[1]!)).toBe('OJ');
    expect(run.txs[1]!.errors).toEqual([15]);
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    for (const text of [tr, en]) {
      expect(text).toContain('01001010');
      expect(text).toContain('OJ');
      expect(text).toContain('0x4F');
    }
    expect(tr).toContain('16. bitin');
    expect(en).toContain('bit 16');
  });

  it('saat ilerledikçe sahnedeki her şey yalnız artar; ilk adımda yalnız bileşenler, son adımda mesaj hedefte', () => {
    const first = frameAt(run, 0);
    expect([first.bitsShown, first.cleanTo, first.noisyTo, first.sampled, first.decoded]).toEqual([0, 0, 0, 0, 0]);
    // İki gönderim ayrı denetlenir: son adımda aynı mesaj yeniden gönderildiği için sinyal baştan çizilir.
    for (const [from, to] of [[0, 6], [6, 7]] as const) {
      let prev = frameAt(run, from + 0.001);
      for (let k = 1; k <= 40; k++) {
        const f = frameAt(run, from + ((to - from) * k) / 40);
        for (const k of ['bitsShown', 'cleanTo', 'noisyTo', 'sampled', 'decoded'] as const) expect(f[k]).toBeGreaterThanOrEqual(prev[k] - 1e-9);
        prev = f;
      }
    }
    expect(frameAt(run, 6).tx).toBe(run.txs[0]);
    expect(frameAt(run, 6)).toMatchObject({ bitsShown: 16, cleanTo: 16, noisyTo: 16, sampled: 16, decoded: 2, messageAt: null, signalAt: null });
    const last = frameAt(run, 7);
    expect(last.tx).toBe(run.txs[1]);
    expect(last.decoded).toBe(2);
    // Parazit adımı yarıdayken sinyal kanalda, alıcı henüz çözmedi.
    expect(frameAt(run, 6.3)).toMatchObject({ decoded: 0 });
    expect(frameAt(run, 6.3).signalAt).not.toBeNull();
  });

  it('terminal: vericide bitler kodlamadan sonra, alıcıda baytlar çözüldükçe görünür', () => {
    expect(senderLines(frameAt(run, 1))).toEqual(["$ printf 'OK' | xxd -b"]);
    expect(senderLines(frameAt(run, 2))[1]).toBe(xxdLine([0x4f, 0x4b]));
    expect(receiverLines(frameAt(run, 5))).toEqual(['$ xxd -b gelen.bin']);
    expect(receiverLines(frameAt(run, 5.5))[1]).toBe(xxdLine([0x4f]));
    expect(receiverLines(frameAt(run, 7))[1]).toBe(xxdLine([0x4f, 0x4a]));
  });
});

describe('Haberleşme modeli deneyinin metinleri', () => {
  const VARIANTS: HaberParams[] = NOISES.flatMap((noise) => ['OK', 'A', 'Hi42', 'Root', 'zz'].map((message) => ({ message, noise })));
  const used = new Set<string>();
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    expect(keysOf(haberLabTexts.en.steps)).toEqual(keysOf(haberLabTexts.tr.steps));
    expect(keysOf(haberLabTexts.en.controls)).toEqual(keysOf(haberLabTexts.tr.controls));
    for (const lang of LANGS) {
      expect(keysOf(haberLabTexts[lang].controls.errors)).toEqual([...MESSAGE_ERRORS].sort());
      expect(keysOf(haberLabTexts[lang].controls.noiseNames)).toEqual([...NOISES].sort());
      expect(keysOf(haberLabTexts[lang].controls.noiseText)).toEqual([...NOISES].sort());
    }
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor ve yazım kurallarına uyuyor', () => {
    const problems: string[] = [];
    for (const p of VARIANTS) {
      const lab = experiment(p);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const t of lab.texts) for (const part of [t.title, ...t.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const t of lab.texts) {
          const r = renderText(t, haberLabTexts[lang].steps, {}, haberLabTexts[lang].and);
          for (const s of [r.baslik, r.metin]) if (/\{\w+\}/.test(s) || STYLE.test(s)) problems.push(`${lang} ${JSON.stringify(p)}: ${s}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(haberLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metinler sonuca uyar: hatasız, tek hata, çok hata ve yazdırılamayan bayt', () => {
    const body = (p: HaberParams) => experiment(p).texts.flatMap((t) => t.body.map((b) => b.key));
    expect(body({ message: 'OK', noise: 'zayif' })).toContain('cozme-dogru');
    expect(body({ message: 'OK', noise: 'parazit' })).toEqual(expect.arrayContaining(['ornek-hata-tek', 'cozme-hata']));
    // Güçlü gürültüde OK mesajının ilk biti de bozulur; 0xCF yazdırılamaz.
    expect(receivedText(transmit({ message: 'OK', noise: 'guclu' }))).toContain('.');
    expect(body({ message: 'OK', noise: 'guclu' })).toEqual(expect.arrayContaining(['ornek-hata', 'cozme-nokta']));
  });

  it('kontrol metinleri yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const c = haberLabTexts[lang].controls;
      const all = [haberLabTexts[lang].hint, c.message, c.send, c.messageHint, c.noise, ...Object.values(c.errors), c.sourceMsg, c.senderBits, ...Object.values(c.noiseText), c.receiverOk, c.receiverErr, c.destMsg, c.destWait];
      expect(all.filter((s) => STYLE.test(s))).toEqual([]);
    }
  });
});

describe('Haberleşme modeli sahnesi', () => {
  const VIEWS = [HABER_WIDE, HABER_NARROW];

  it('bileşen adları ve mesaj kutulara, gürültü ve protokol yazıları kendi kutularına sığar', () => {
    const problems: string[] = [];
    for (const v of VIEWS)
      for (const lang of LANGS) {
        const s = haberLabTexts[lang].scene;
        for (const b of BOXES) if (textWidth(s[b], v.font - 1) > v.size[b][0] - 10) problems.push(`${lang} ${v.width} ${s[b]}`);
        for (const b of ['kaynak', 'hedef'] as const) if (textWidth('WWWW', v.font + 1, true) > v.size[b][0] - 10) problems.push(`${v.width} mesaj`);
        for (const t of [s.gurultu, ...Object.values(s.noise)]) if (textWidth(t, v.font - 1) > v.noiseBox[0] - 10) problems.push(`${lang} ${v.width} ${t}`);
        // Protokol etiketi verici ile alıcının altındaki çizginin ortasında, kanal adı kanalın altında kalır.
        const cab = cableOf(v);
        if (textWidth(s.protokol, v.font - 2, true) + 20 > v.pos.alici[0] - v.pos.verici[0] - 20) problems.push(`${lang} ${v.width} protokol`);
        if (textWidth(s.kanal, v.font - 2) > cab.x1 - cab.x0 - 8) problems.push(`${lang} ${v.width} kanal`);
      }
    expect(problems).toEqual([]);
  });

  it('satır adları ve eksen yazıları bit ızgarasına girmez; dört karakterde bitler ve karakter etiketleri yerine sığar', () => {
    const problems: string[] = [];
    for (const v of VIEWS) {
      const cw = cellWidth(v, MAX_CHARS * 8);
      const digit = Math.min(v.font - 1, Math.floor(cw / 0.68));
      if (digit < 10) problems.push(`${v.width} bit yazısı küçük: ${digit}`);
      if (digit * 0.62 > cw - 2) problems.push(`${v.width} bit yazısı hücreye sığmıyor`);
      if (textWidth('W 0x57', v.font - 2, true) > 8 * cw - 6) problems.push(`${v.width} karakter etiketi`);
      if (textWidth('−5 V', v.font - 3, true) > v.left - 8) problems.push(`${v.width} eksen yazısı`);
      for (const lang of LANGS)
        for (const r of ROW_LABELS) {
          const w = textWidth(haberLabTexts[lang].scene.rows[r], v.font - 1);
          // Geniş ekranda ad solda, eksen yazılarının soluna; dar ekranda satırın üstünde.
          const room = v.labelAbove ? v.width - 12 : v.left - 8 - textWidth('−5 V', v.font - 3, true) - 6;
          if (w > room) problems.push(`${lang} ${v.width} ${r}`);
        }
    }
    expect(problems).toEqual([]);
  });

  it('dar ekranda satır adı kendi satırının üstündeki satıra değmez; geniş ekranda ad eksen yazılarıyla çakışmaz', () => {
    const v = HABER_NARROW;
    // Ad, üstündeki satırın en alt noktasından ve kendi satırının en üstünden en az yazı boyu kadar uzakta.
    expect(v.labelY.bitler - (v.protoY + 10)).toBeGreaterThanOrEqual(v.font);
    expect(v.sentCharsY - v.labelY.bitler).toBeGreaterThanOrEqual(v.font);
    expect(voltY(v.clean, LEVEL) - v.labelY.gonderilen).toBeGreaterThanOrEqual(4);
    expect(v.labelY.gonderilen - v.bitsY).toBeGreaterThanOrEqual(v.font);
    expect(v.noisy[0] - v.labelY.alinan).toBeGreaterThanOrEqual(4);
    expect(v.labelY.alinan - v.clean[1]).toBeGreaterThanOrEqual(v.font);
    expect(v.labelY.okunan - v.noisy[1]).toBeGreaterThanOrEqual(v.font);
    expect(v.receivedY - v.labelY.okunan).toBeGreaterThanOrEqual(v.font);
    const w = HABER_WIDE;
    for (const r of ['gonderilen', 'alinan'] as const) {
      const band = r === 'gonderilen' ? w.clean : w.noisy;
      const ticks = [LEVEL, 0, -LEVEL].map((t) => voltY(band, t) + 4);
      // Satır adı solda, eksen yazıları sağa yaslı; aynı yüksekliğe düşseler de yatayda ayrıdırlar, bunu üstteki test denetler.
      expect(ticks.every((y) => y > band[0] && y < band[1] + 6)).toBe(true);
    }
  });

  it('bütün satırlar sahnenin içinde, sırayla aşağı iner; telefonda sahne kısa kalır', () => {
    for (const v of VIEWS) {
      const ys = [v.noiseY - v.noiseBox[1] / 2, v.pos.verici[1], v.protoY, v.sentCharsY, v.bitsY, v.clean[0], v.clean[1], v.noisy[0], v.noisy[1], v.receivedY, v.receivedCharsY];
      expect(ys.every((y, i) => i === 0 || y > (ys[i - 1] as number))).toBe(true);
      expect(ys[0]).toBeGreaterThan(0);
      expect(v.receivedCharsY + 4).toBeLessThan(v.height);
      expect(v.right).toBeLessThanOrEqual(v.width - 6);
      // Kutular ve gürültü kaynağı birbirine değmez, sahnenin içindedir; oklar görünecek kadar uzun, kanal uzun.
      const rects = [
        ...BOXES.map((b) => boxRect(v, b)),
        { x0: (cableOf(v).x0 + cableOf(v).x1) / 2 - v.noiseBox[0] / 2, x1: (cableOf(v).x0 + cableOf(v).x1) / 2 + v.noiseBox[0] / 2, y0: v.noiseY - v.noiseBox[1] / 2, y1: v.noiseY + v.noiseBox[1] / 2 },
      ];
      rects.forEach((a, i) => {
        expect(a.x0 >= 4 && a.x1 <= v.width - 4 && a.y0 >= 4).toBe(true);
        rects.slice(i + 1).forEach((b) => expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0).toBe(true));
      });
      for (const [a, b] of [arrowOf(v, 'kaynak', 'verici'), arrowOf(v, 'alici', 'hedef')]) expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThanOrEqual(14);
      expect(cableOf(v).x1 - cableOf(v).x0).toBeGreaterThanOrEqual(120);
      expect(v.pos.verici[1]).toBe(v.pos.alici[1]);
      // Protokol çizgisi kutuların altından geçer, gürültü kaynağı kanalın üstündedir.
      expect(v.protoY - 10).toBeGreaterThan(Math.max(boxRect(v, 'verici').y1, boxRect(v, 'alici').y1) + 8);
      expect(v.noiseY + v.noiseBox[1] / 2).toBeLessThan(cableOf(v).y - 30);
    }
    expect(HABER_NARROW.height).toBeLessThanOrEqual(450);
    expect(HABER_NARROW.width).toBe(400);
  });
});
