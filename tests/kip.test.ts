import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { kipLabTexts } from '../src/i18n/kip-deney.ts';
import { KIP_PARTS } from '../src/components/sahneler/KipSahnesi.tsx';
import {
  ALL_PARAMS,
  ASM,
  dotAt,
  experiment,
  frameAt,
  INSTRUCTIONS,
  KIP_NARROW,
  KIP_WIDE,
  LESSON_STAGES,
  lesson,
  memoryBar,
  outcome,
  PRIVILEGED,
  ringAt,
  rowY,
  RUNNERS,
  textWidth,
  visible,
  type KipLayout,
  type Params,
} from '../src/lib/kip.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const P = (over: Partial<Params>): Params => ({ instr: 'topla', runner: 'uygulama', ...over });

describe('Kip benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    expect(outcome(P({}))).toEqual({ result: 'calisti', fault: null, killed: false });
    expect(outcome(P({ instr: 'kendi' }))).toEqual({ result: 'calisti', fault: null, killed: false });
    expect(outcome(P({ instr: 'cli' }))).toEqual({ result: 'tuzak', fault: 'koruma', killed: true });
    expect(outcome(P({ instr: 'out' }))).toEqual({ result: 'tuzak', fault: 'koruma', killed: true });
    expect(outcome(P({ instr: 'cekirdek' }))).toEqual({ result: 'tuzak', fault: 'sayfa', killed: true });
    expect(outcome(P({ instr: 'syscall' }))).toEqual({ result: 'gecis', fault: null, killed: false });
    expect(outcome(P({ instr: 'cli', runner: 'cekirdek' })).result).toBe('calisti');
    expect(outcome(P({ instr: 'syscall', runner: 'cekirdek' })).result).toBe('dogrudan');
  });

  it('her ayarda: çekirdek hiçbir zaman tuzağa düşmez; süreç yalnız tuzakta sonlanır', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      if (p.runner === 'cekirdek') expect(o.killed).toBe(false);
      expect(o.killed).toBe(o.result === 'tuzak');
      expect(o.fault !== null).toBe(o.result === 'tuzak');
      // Halka 3'te ayrıcalıklı komut hep tuzaktır.
      if (p.runner === 'uygulama' && PRIVILEGED.includes(p.instr)) expect(o.fault).toBe('koruma');
    }
    expect(ALL_PARAMS).toHaveLength(INSTRUCTIONS.length * RUNNERS.length);
  });

  it('ders adımları anlattıkları sonucu verir', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'kullanici', 'ayricalikli', 'bellek', 'cagri', 'cekirdekte']);
    const at = (id: string) => outcome(LESSON_STAGES.find((s) => s.id === id)!.p);
    expect(at('kullanici').result).toBe('calisti');
    expect(at('ayricalikli')).toMatchObject({ result: 'tuzak', fault: 'koruma' });
    expect(at('bellek')).toMatchObject({ result: 'tuzak', fault: 'sayfa' });
    expect(at('cagri').result).toBe('gecis');
    expect(at('cekirdekte').result).toBe('calisti');
    // Son adım, tuzağa düşen komutun aynısını çekirdekte çalıştırır.
    expect(LESSON_STAGES.at(-1)!.p.instr).toBe(LESSON_STAGES.find((s) => s.id === 'ayricalikli')!.p.instr);
  });

  it('halka: uygulama 3te başlar; tuzakta 0da kalır, çağrıda 0a inip 3e döner; çekirdek hep 0dadır', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const start = ringAt(p, 'komut', 0);
      const end = ringAt(p, 'komut', 1);
      if (p.runner === 'cekirdek') {
        expect([start, end]).toEqual([0, 0]);
        continue;
      }
      expect(start).toBe(3);
      expect(end).toBe(o.result === 'tuzak' ? 0 : 3);
      const low = Math.min(...Array.from({ length: 101 }, (_, i) => ringAt(p, 'komut', i / 100)));
      expect(low).toBe(o.result === 'gecis' || o.result === 'tuzak' ? 0 : 3);
      for (let i = 0; i <= 100; i++) {
        const r = ringAt(p, 'komut', i / 100);
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(3);
      }
    }
    expect(ringAt(P({ instr: 'cli' }), 'bos', 1)).toBe(3);
  });

  it('adımın içindeki sıra: komut, denetim, sonuç, çekirdek, sonlanma', () => {
    for (const p of ALL_PARAMS) {
      let seen = 0;
      for (let i = 0; i <= 100; i++) {
        const v = visible(p, 'komut', i / 100);
        const n = [v.instr, v.check, v.result, v.kernel, v.killed || v.back].filter(Boolean).length;
        expect(n).toBeGreaterThanOrEqual(seen);
        seen = n;
        if (v.check) expect(v.instr).toBe(true);
        if (v.result) expect(v.check).toBe(true);
        if (v.kernel || v.killed || v.back) expect(v.result).toBe(true);
        if (v.killed) expect(v.kernel).toBe(true);
      }
      const end = visible(p, 'komut', 1);
      expect(end.killed).toBe(outcome(p).killed);
      expect(end.back).toBe(outcome(p).result === 'gecis');
    }
    const bos = visible(P({}), 'bos', 1);
    expect([bos.instr, bos.check, bos.result, bos.kernel, bos.killed, bos.back]).toEqual([false, false, false, false, false, false]);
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

describe('Kip dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/08-isletim-sistemine-giris/cekirdek-kullanici-kipi/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of KIP_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinleri benzetimin sonucunu söyler', () => {
    const t = front(tr).adimlar;
    const e = front(en).adimlar;
    expect(t.ayricalikli!.metin).toContain('genel koruma hatası');
    expect(e.ayricalikli!.metin).toContain('general protection fault');
    expect(t.bellek!.metin).toContain('sayfa hatası');
    expect(e.bellek!.metin).toContain('page fault');
    expect(t.cagri!.metin).toContain('devam eder');
    expect(e.cagri!.metin).toContain('keeps running');
    expect(t.cekirdekte!.metin).toContain('komut çalışır');
    expect(e.cekirdekte!.metin).toContain('instruction runs');
  });

  it('sorularda doğru cevap: sayfa hatası, sistem çağrısı, halka 0 ve 3, kesmeleri kapatmak', () => {
    expect(outcome(P({ instr: 'cekirdek' })).fault).toBe('sayfa');
    for (const [text, answers] of [
      [tr, ['sayfa hatası', 'Sistem çağrısı', 'halka 0 ve halka 3', 'kesmeleri kapatıp']],
      [en, ['page fault', 'system call', 'ring 0 and ring 3', 'turning off interrupts']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Kip deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = kipLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['modes', 'results', 'faults', 'handled', 'states', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['instrs', 'runners', 'cells'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = kipLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          // İngilizcede ad cümle ortasında büyük harfle başlamaz.
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out) || /[a-z,;] The\b/.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(kipLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = kipLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const [h, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(h).toContain(p.runner === 'cekirdek' ? 'halka 0' : 'halka 3');
      expect(r.startsWith(s.names[p.runner])).toBe(true);
      expect(r.includes('SIGSEGV')).toBe(o.killed);
      if (o.fault === 'koruma') expect(r).toContain('genel koruma hatası');
      if (o.fault === 'sayfa') expect(r).toContain('sayfa hatası');
      if (o.result === 'gecis') expect(r).toContain('sysret');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = kipLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Kip sahnesi', () => {
  it('halkalar ve kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    for (const v of [KIP_WIDE, KIP_NARROW] as KipLayout[])
      for (const lang of LANGS) {
        const s = kipLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const [r3, r2, r1, r0] = v.radii;
        if (!(r3 > r2 && r2 > r1 && r1 > r0)) problems.push(`${tag} yarıçap sırası`);
        if (v.cx - r3 < 0 || v.cy - r3 < 0 || v.cx + r3 > v.cpu[0] - 8 || v.cy + r3 > v.footY - fs - 2) problems.push(`${tag} halkalar taşar`);
        if (v.cpu[3] > v.memory[2] - 6 || v.memory[3] > v.footY - fs || v.cpu[1] > v.width || v.memory[1] > v.width) problems.push(`${tag} kutular`);
        // Halka 3 bandına uygulamalar yazısı, merkeze çekirdek yazısı sığar.
        const band = r3 - r2;
        if (fs + 4 > band) problems.push(`${tag} halka 3 bandı dar`);
        const chord = 2 * Math.sqrt(r3 * r3 - ((r3 + r2) / 2) ** 2);
        if (textWidth(s.apps, fs - 1) > chord - 8) problems.push(`${tag} ${s.apps} sığmaz`);
        if (Math.max(textWidth(s.kernel, fs - 1), textWidth(s.ring0, fs - 2)) > 2 * r0 - 8) problems.push(`${tag} merkez yazısı sığmaz`);
        // Nokta çekirdekteyken merkezin içinde ve yazıların altında; halka 3'teyken bandın içinde.
        const d0 = dotAt(v, 0);
        if (Math.hypot(d0.x - v.cx, d0.y - v.cy) + d0.r > r0 + 1 || d0.y - d0.r < v.cy + fs - 2) problems.push(`${tag} nokta yazıya değer`);
        const d3 = dotAt(v, 3);
        const dist3 = Math.hypot(d3.x - v.cx, d3.y - v.cy);
        if (dist3 - d3.r < r2 - 1 || dist3 + d3.r > r3 + 1) problems.push(`${tag} nokta bandın dışında`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);

        // İşlemci satırları kutuda ve sığar.
        const inner = v.cpu[1] - v.cpu[0] - 2 * v.pad;
        const rows = [
          ...Object.values(s.modes).map((m) => s.mode.replace('{m}', m)),
          ...Object.values(s.results),
          ...Object.values(s.faults),
          ...Object.values(s.handled),
          s.back,
          ...Object.values(s.states).map((x) => s.process.replace('{s}', x)),
        ];
        for (const t of rows) if (textWidth(t, fs - 1) > inner) problems.push(`${tag} ${t} sığmaz`);
        for (const a of Object.values(ASM)) if (textWidth(a, fs - 1) > inner) problems.push(`${tag} ${a} sığmaz`);
        if (rowY(v, v.cpu, 5) + 4 > v.cpu[3]) problems.push(`${tag} süreç satırı kutunun dışında`);

        // Bellek çubuğu: başlığın altında, kutunun içinde; iki alanın adı yarısına sığar.
        const bar = memoryBar(v);
        if (bar.y0 - 14 < rowY(v, v.memory, 0) + 2 || bar.y1 + 4 > v.memory[3]) problems.push(`${tag} bellek çubuğu`);
        const half = bar.split - bar.x0 - 12;
        if (textWidth(s.user, fs - 2) > half) problems.push(`${tag} ${s.user} sığmaz`);
        if (textWidth(s.pages, fs - 2) > bar.x1 - bar.x0 || bar.y1 + fs + 8 > v.memory[3]) problems.push(`${tag} sayfa notu`);
        if (textWidth(s.kernelSpace, fs - 2) > bar.x1 - bar.split - 12) problems.push(`${tag} ${s.kernelSpace} sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(KIP_NARROW.height).toBeLessThanOrEqual(290);
  });
});
