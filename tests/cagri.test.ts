import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { cagriLabTexts } from '../src/i18n/cagri-deney.ts';
import { CAGRI_PARTS } from '../src/components/sahneler/CagriSahnesi.tsx';
import {
  ALL_PARAMS,
  CAGRI_NARROW,
  CAGRI_WIDE,
  CALLS,
  CHECKS,
  ERRNO,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  NUMBER,
  outcome,
  PID,
  REGISTERS,
  rowY,
  SOURCE,
  SYSCALL_OF,
  SYSCALLS,
  textWidth,
  visible,
  type Box,
  type CagriLayout,
  type Params,
  type Stage,
} from '../src/lib/cagri.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'cagri', p, from: 0, to: 6 });

describe('Sistem çağrısı benzetimi', () => {
  it('elle hesaplanan sonuçlar', () => {
    const o = (call: Params['call'], user: Params['user'] = 'normal') => outcome({ call, user });
    expect(o('write')).toMatchObject({ kind: 'yazildi', rax: 7, ret: 7, errno: null });
    expect(o('getpid')).toMatchObject({ kind: 'pid', rax: PID, ret: PID, checks: [] });
    expect(o('gizli')).toMatchObject({ kind: 'EACCES', rax: -13, ret: -1, errno: 'EACCES', newFd: null });
    expect(o('gizli', 'root')).toMatchObject({ kind: 'acildi', rax: 3, ret: 3, newFd: 3 });
    expect(o('yok', 'root')).toMatchObject({ rax: -2, errno: 'ENOENT' });
    expect(o('kotu', 'root')).toMatchObject({ rax: -9, errno: 'EBADF' });
    expect(NUMBER).toEqual({ read: 0, write: 1, getpid: 39, openat: 257 });
  });

  it('her ayarda: hata eksi kodla döner, program -1 görür; denetimler ilk başarısızda durur', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      if (o.errno) {
        expect([o.rax, o.ret]).toEqual([-ERRNO[o.errno], -1]);
        expect(o.checks.at(-1)!.ok).toBe(false);
        expect(o.checks.slice(0, -1).every((c) => c.ok)).toBe(true);
      } else {
        expect(o.rax).toBe(o.ret);
        expect(o.rax).toBeGreaterThanOrEqual(0);
        expect(o.checks.every((c) => c.ok)).toBe(true);
      }
      // Denetimler çağrının çekirdek işlevine aittir.
      const own = CHECKS[SYSCALL_OF[p.call]];
      o.checks.forEach((c, i) => expect(c.id).toBe(own[i]));
      // Yalnız root kullanıcısı sonucu değiştirebilir, o da yalnız izin denetiminde.
      const other = outcome({ ...p, user: p.user === 'root' ? 'normal' : 'root' });
      if (p.call !== 'gizli') expect(other).toEqual(o);
      // rax'a önce çağrının numarası konur.
      expect(REGISTERS[p.call][0]).toEqual(['rax', String(NUMBER[SYSCALL_OF[p.call]])]);
    }
  });

  it('çağrının sırası: yazmaçlar, geçiş, tablo, işlev, denetim, sonuç, dönüş', () => {
    for (const p of ALL_PARAMS) {
      const st = full(p);
      const o = outcome(p);
      let order = 0;
      for (let i = 0; i <= 600; i++) {
        const v = visible(st, i / 600);
        const n = [v.regs > 0, v.go !== null || v.kernel || v.row, v.row, v.fn, v.checks > 0 || v.result, v.result, v.back !== null || v.raxResult, v.raxResult, v.returned].filter(Boolean).length;
        expect(n, `${JSON.stringify(p)} ${v.pos}`).toBeGreaterThanOrEqual(order);
        order = n;
        if (v.kernel) expect(v.regs).toBe(REGISTERS[p.call].length);
        if ((v.row || v.fn || v.checks > 0) && !v.raxResult) expect(v.kernel).toBe(true);
        if (v.raxResult || v.returned) expect(v.kernel).toBe(false);
        if (v.result) expect(v.checks).toBe(o.checks.length);
      }
      const end = visible(st, 1);
      expect([end.kernel, end.returned, end.go, end.back]).toEqual([false, true, null, null]);
    }
  });

  it('ders adımları çağrıyı altı parçada sırayla oynatır; sonra izin hatası ve root', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'cagri', 'yazmaclar', 'gecis', 'tablo', 'denetim', 'donus', 'hata', 'root']);
    LESSON_STAGES.slice(1, 7).forEach((s, i) => expect([s.from, s.to, s.p.call]).toEqual([i, i + 1, 'write']));
    const at = (id: string, q: number) => visible(LESSON_STAGES.find((s) => s.id === id)!, q);
    expect(at('cagri', 1)).toMatchObject({ callLit: true, regs: 0 });
    expect(at('yazmaclar', 1)).toMatchObject({ regs: 4, kernel: false, go: null });
    expect(at('gecis', 1)).toMatchObject({ kernel: true, row: false });
    expect(at('tablo', 1)).toMatchObject({ row: true, fn: true, checks: 0 });
    expect(at('denetim', 1)).toMatchObject({ checks: 2, result: true, back: null });
    expect(at('donus', 1)).toMatchObject({ kernel: false, returned: true });
    expect(outcome(LESSON_STAGES.find((s) => s.id === 'hata')!.p).errno).toBe('EACCES');
    expect(outcome(LESSON_STAGES.find((s) => s.id === 'root')!.p).newFd).toBe(3);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ call: 'yok', user: 'normal' }).stages]) {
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

describe('Sistem çağrısı dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/isletim/08-isletim-sistemine-giris/sistem-cagrilari/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of CAGRI_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinlerindeki sayılar benzetimden gelir', () => {
    for (const text of [tr, en]) {
      const a = front(text).adimlar;
      expect(a.hata!.metin).toContain(String(NUMBER.openat));
      expect(a.hata!.metin).toContain(String(outcome({ call: 'gizli', user: 'normal' }).rax));
      expect(a.hata!.metin).toContain('EACCES');
      expect(a.root!.metin).toContain(String(outcome({ call: 'gizli', user: 'root' }).newFd));
      expect(a.denetim!.metin).toContain(String(outcome({ call: 'write', user: 'normal' }).rax));
      expect(a.tablo!.metin).toContain(`${NUMBER.write}`);
    }
  });

  it('sorularda doğru cevap: rax, izin yok, giriş noktası, toplama', () => {
    for (const [text, answers] of [
      [tr, ['rax', 'izni yok', 'giriş noktasından', 'İki sayıyı toplamak']],
      [en, ['rax', 'no permission', 'entry point', 'Adding two numbers']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Sistem çağrısı deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = cagriLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['checks', 'fdNames', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['calls', 'users'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = cagriLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          // İngilizcede ad cümle ortasında büyük harfle başlamaz.
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out) || /[a-z,;] The\b/.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(cagriLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = cagriLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const [, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(r).toContain(`sys_${SYSCALL_OF[p.call]}`);
      expect(r).toContain(`${NUMBER[SYSCALL_OF[p.call]]} numaralı`);
      expect(r).toContain(String(o.rax));
      // Argümanlar yalnız sahnede yazmaçlara konuyorsa anılır; getpid'de yalnız rax dolar.
      expect(r.includes('rdi')).toBe(REGISTERS[p.call].length > 1);
      if (o.errno) expect(r).toContain(`errno'yu ${o.errno} yapar`);
      else expect(r).toContain(`program ${o.ret} değerini alır`);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = cagriLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names).filter((x) => !x.startsWith('/'))].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Sistem çağrısı sahnesi', () => {
  it('kutular sütunlarında, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] <= b[1] && a[2] >= b[2] && a[3] <= b[3];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [CAGRI_WIDE, CAGRI_NARROW] as CagriLayout[])
      for (const lang of LANGS) {
        const s = cagriLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const user: [string, Box][] = [
          ['program', v.program],
          ['regs', v.regs],
          ['fds', v.fds],
        ];
        const kernel: [string, Box][] = [
          ['table', v.table],
          ['fn', v.fn],
        ];
        for (const [n, b] of user) if (!inside(b, v.userCol) || b[2] < v.headerY + 4) problems.push(`${tag} ${n} kullanıcı sütununda değil`);
        for (const [n, b] of kernel) if (!inside(b, v.kernelCol) || b[2] < v.headerY + 4) problems.push(`${tag} ${n} çekirdek sütununda değil`);
        const all = [...user, ...kernel];
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (overlap(all[i]![1], all[j]![1])) problems.push(`${tag} ${all[i]![0]} ${all[j]![0]} üst üste`);
        if (overlap(v.userCol, v.kernelCol) || v.userCol[3] > v.footY - fs || v.kernelCol[1] > v.width) problems.push(`${tag} sütunlar`);
        for (const [label, col] of [
          [s.userCol, v.userCol],
          [s.kernelCol, v.kernelCol],
        ] as const)
          if (18 + textWidth(label, fs - 2) > col[1] - col[0] - 4) problems.push(`${tag} ${label} sığmaz`);

        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        const fits = (b: Box, texts: readonly string[], f: number, name: string) => {
          for (const t of texts) if (textWidth(t, f) > inner(b)) problems.push(`${tag} ${name}: ${t} sığmaz`);
        };
        const fill = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
        fits(v.program, [fill(s.program, { u: 1000 })], fs, 'program');
        fits(v.program, [...Object.values(SOURCE), fill(s.ret, { r: PID }), fill(s.errno, { e: 'EACCES' })], fs - 1, 'program');
        fits(v.regs, [s.regs], fs, 'yazmaç');
        fits(v.regs, Object.values(REGISTERS).flatMap((rs) => rs.map(([n, x]) => `${n.padEnd(4)}${x}`)).concat(`rax ${PID}`), fs - 1, 'yazmaç');
        fits(v.table, [s.table], fs, 'tablo');
        fits(v.table, SYSCALLS.map((n) => `${String(NUMBER[n]).padEnd(4)}sys_${n}`), fs - 1, 'tablo');
        fits(v.fn, [s.fn], fs, 'işlev');
        fits(
          v.fn,
          [...Object.values(s.checks).flatMap((c) => [c.ok, c.bad]), s.none, fill(s.resultErr, { r: -13, e: 'EACCES' }), fill(s.result, { r: PID }), ...SYSCALLS.map((n) => `sys_${n}()`)],
          fs - 1,
          'işlev',
        );
        fits(v.fds, [s.fds], fs, 'tanıtıcı');
        // Dört çip; adları çipe sığar.
        const gap = v.width < 500 ? 5 : 8;
        const chipW = (inner(v.fds) - 3 * gap) / 4;
        for (const name of [...Object.values(s.fdNames), s.missing]) if (textWidth(name, fs - 3) > chipW - 4) problems.push(`${tag} ${name} çipe sığmaz`);
        const chipBottom = rowY(v, v.fds, 0) + (v.width < 500 ? 6 + 26 : 8 + 34);
        if (chipBottom + 3 > v.fds[3]) problems.push(`${tag} çipler kutunun dışında`);
        // Satırlar kutularında kalır.
        for (const [b, n] of [
          [v.program, 3],
          [v.regs, 4],
          [v.table, SYSCALLS.length],
          [v.fn, 4],
        ] as const)
          if (rowY(v, b, n) + 4 > b[3]) problems.push(`${tag} ${n}. satır kutunun dışında`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(CAGRI_NARROW.height).toBeLessThanOrEqual(290);
    expect(CALLS.every((c) => REGISTERS[c].length <= 4)).toBe(true);
  });
});
