import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { kimlikLabTexts } from '../src/i18n/kimlik-deney.ts';
import { KIMLIK_PARTS } from '../src/components/sahneler/KimlikSahnesi.tsx';
import {
  ACTIONS,
  ALL_PARAMS,
  allowed,
  experiment,
  frameAt,
  KIMLIK_NARROW,
  KIMLIK_WIDE,
  LESSON_STAGES,
  lesson,
  outcome,
  PEOPLE,
  PERMS,
  personRows,
  ROLES,
  rowY,
  STATUS_CODE,
  textWidth,
  visible,
  type KimlikLayout,
  type Params,
} from '../src/lib/kimlik.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
const P = (over: Partial<Params>): Params => ({ who: 'ayse', mfa: false, role: 'editor', action: 'oku', ...over });

describe('Kimlik benzetimi', () => {
  it('elle hesaplanan girişler', () => {
    expect(outcome(P({}))).toEqual({ f1: 'gecti', f2: 'kapali', session: true, status: 'izin' });
    // Çalınmış parola doğru paroladır; ikinci adım kapalıysa saldırgan girer.
    expect(outcome(P({ who: 'saldirgan' }))).toEqual({ f1: 'gecti', f2: 'kapali', session: true, status: 'izin' });
    expect(outcome(P({ who: 'saldirgan', mfa: true }))).toEqual({ f1: 'gecti', f2: 'gecmedi', session: false, status: 'oturumsuz' });
    expect(outcome(P({ mfa: true }))).toEqual({ f1: 'gecti', f2: 'gecti', session: true, status: 'izin' });
    expect(outcome(P({ who: 'tahminci', mfa: true }))).toEqual({ f1: 'gecmedi', f2: 'sorulmadi', session: false, status: 'oturumsuz' });
    expect(outcome(P({ who: 'tahminci' }))).toEqual({ f1: 'gecmedi', f2: 'kapali', session: false, status: 'oturumsuz' });
    expect(outcome(P({ action: 'sil' })).status).toBe('yasak');
    expect(outcome(P({ role: 'yonetici', action: 'sil' })).status).toBe('izin');
    expect(STATUS_CODE).toEqual({ izin: 200, yasak: 403, oturumsuz: 401 });
  });

  it('her ayarda: Ayşe hep girer, ikinci adım saldırganı durdurur, 401 oturumsuz, 403 izinsiz demektir', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      if (p.who === 'ayse') expect(o.session).toBe(true);
      if (p.who === 'tahminci') expect(o.session).toBe(false);
      if (p.who === 'saldirgan') expect(o.session).toBe(!p.mfa);
      if (!p.mfa) expect(o.f2).toBe('kapali');
      expect(o.status === 'oturumsuz').toBe(!o.session);
      expect(o.status === 'yasak').toBe(o.session && !allowed(p.role, p.action));
      // Rol yalnız girişten sonra önem taşır; giriş sonucu rolden ve işlemden bağımsızdır.
      expect(outcome({ ...p, role: 'okuyucu', action: 'oku' }).session).toBe(o.session);
    }
    expect(new Set(ALL_PARAMS.map((p) => JSON.stringify(p))).size).toBe(PEOPLE.length * 2 * ROLES.length * ACTIONS.length);
  });

  it('roller iç içedir: okuyucunun her izni editörde, editörünki yöneticide de var', () => {
    for (const a of PERMS.okuyucu) expect(PERMS.editor).toContain(a);
    for (const a of PERMS.editor) expect(PERMS.yonetici).toContain(a);
    expect(PERMS.yonetici).toEqual([...ACTIONS]);
  });

  it('ders adımları anlattıkları sonucu verir', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'parola', 'calinti', 'ikinci-adim', 'engel', 'yetki', 'oturumsuz']);
    const at = (id: string) => outcome(LESSON_STAGES.find((s) => s.id === id)!.p);
    expect(at('parola').session).toBe(true);
    expect(at('calinti')).toMatchObject({ f2: 'kapali', session: true });
    expect(at('ikinci-adim')).toMatchObject({ f2: 'gecti', session: true });
    expect(at('engel')).toMatchObject({ f1: 'gecti', f2: 'gecmedi', session: false });
    expect(at('yetki').status).toBe('yasak');
    expect(at('oturumsuz').status).toBe('oturumsuz');
  });

  it('adımın içindeki sıra: paket, parola, kod, sonuç; istekte giriş tamdır', () => {
    const bos = visible('bos', 1);
    expect([bos.f1, bos.f2, bos.result, bos.target, bos.status]).toEqual([false, false, false, false, false]);
    const order = (q: number) => visible('giris', q);
    let seen = 0;
    for (let i = 0; i <= 100; i++) {
      const v = order(i / 100);
      const n = Number(v.f1) + Number(v.f2) + Number(v.result);
      expect(n).toBeGreaterThanOrEqual(seen);
      if (v.f2) expect(v.f1).toBe(true);
      if (v.result) expect(v.f2).toBe(true);
      if (v.loginPacket !== null) expect(v.f1).toBe(false);
      seen = n;
    }
    expect(order(1)).toMatchObject({ f1: true, f2: true, result: true, target: false, status: false });
    expect(visible('istek', 0)).toMatchObject({ f1: true, f2: true, result: true, status: false });
    expect(visible('istek', 1)).toMatchObject({ target: true, status: true, reqPacket: null });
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

describe('Kimlik dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/guvenlik/14-guvenlik-temelleri/kimlik-dogrulama/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[] };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of KIMLIK_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('adım metinleri benzetimin sonucunu söyler', () => {
    const code = (id: string) => `${STATUS_CODE[outcome(LESSON_STAGES.find((s) => s.id === id)!.p).status]}`;
    for (const text of [tr, en]) {
      const st = front(text).adimlar;
      expect(st.yetki!.metin).toContain(code('yetki'));
      expect(st.oturumsuz!.metin).toContain(code('oturumsuz'));
      expect(st.oturumsuz!.metin).toContain('403');
    }
    expect(front(tr).adimlar.engel!.metin).toContain('reddedilir');
    expect(front(en).adimlar.engel!.metin).toContain('rejected');
  });

  it('sorularda doğru cevap: iki tür faktör, aynı tür, 403, çerez', () => {
    expect(STATUS_CODE[outcome(P({ role: 'okuyucu', action: 'sil' })).status]).toBe(403);
    for (const [text, answers] of [
      [tr, ['kendin olan', 'İkisi de bildiğin', '403', "Ayşe'nin rolüyle"]],
      [en, ['something you are', 'Both are something you know', '403', "Ayşe's role"]],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Kimlik deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = kimlikLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['people', 'roles', 'passwords', 'phones', 'checks', 'login', 'actions', 'perms', 'status', 'foot'] as const)
      expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    expect(keysOf(b.controls.login)).toEqual(keysOf(a.controls.login));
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
          const s = kimlikLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(kimlikLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler: giriş sonucu ve durum kodu', () => {
    const s = kimlikLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const [g, r] = experiment(p).texts.map((x) => renderText(x, s.steps, s.names, s.and).metin) as [string, string];
      expect(g).toContain(o.session ? 'Kimlik doğrulandı' : 'Kimlik doğrulanmadı');
      // Parola geçmediyse kod adımından hiç söz edilmez.
      expect(g.includes('İkinci adım')).toBe(o.f1 === 'gecti');
      expect(r).toContain(`${STATUS_CODE[o.status]}`);
      expect(r).toContain(s.names[`a-${p.action}`]);
      if (o.session) expect(r).toContain(s.names[`r-${p.role}`]);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = kimlikLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Kimlik sahnesi', () => {
  type Box = { readonly name: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const longest = (xs: readonly string[]) => xs.reduce((a, b) => (b.length > a.length ? b : a));

  it('kutular birbirine değmez; her yazı kutusuna sığar ve satırlar kutunun içinde kalır', () => {
    const problems: string[] = [];
    for (const v of [KIMLIK_WIDE, KIMLIK_NARROW] as KimlikLayout[])
      for (const lang of LANGS) {
        const s = kimlikLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const asBox = (name: string, b: readonly [number, number, number, number]): Box => ({ name, x: b[0], y: b[2], w: b[1] - b[0], h: b[3] - b[2] });
        const foot = longest(Object.values(s.foot));
        const boxes: Box[] = [
          asBox('kişi', v.person),
          asBox('giriş', v.auth),
          asBox('uygulama', v.app),
          { name: 'alt satır', x: v.person[0], y: v.footY - fs, w: textWidth(foot, fs - 1), h: fs },
        ];
        for (const b of boxes) if (b.x < 0 || b.y < 0 || b.x + b.w > v.width || b.y + b.h > v.height) problems.push(`${tag} ${b.name} dışarıda`);
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]!, boxes[j]!)) problems.push(`${tag} ${boxes[i]!.name} ile ${boxes[j]!.name}`);
        // Okların üstünde paket yol alır; aralık en az iki paket boyu.
        if (v.auth[0] - v.person[1] < 40) problems.push(`${tag} ok kısa`);

        // Kişi kartı: ortalı satırlar ve çerez kartın içinde.
        const pw = v.person[1] - v.person[0] - 12;
        const rows = personRows(v);
        const lines = [
          ...Object.values(s.people).map((x) => textWidth(x, fs)),
          textWidth(s.account, fs - 1),
          ...Object.values(s.roles).map((r) => textWidth(s.role.replace('{r}', r), fs - 1)),
          ...Object.values(s.passwords).map((x) => textWidth(s.password.replace('{v}', x), fs - 1)),
          ...Object.values(s.phones).map((x) => textWidth(s.phone.replace('{v}', x), fs - 1)),
          textWidth(s.cookie, fs - 2) + 14,
          textWidth(s.noCookie, fs - 2) + 14,
        ];
        if (Math.max(...lines) > pw) problems.push(`${tag} kişi kartı dar`);
        if (rows.cookie + 6 > v.person[3]) problems.push(`${tag} çerez kartın dışında`);
        if (rows.name - fs < v.person[2] + v.fig * 2.95) problems.push(`${tag} ad çizime değer`);

        // Sunucu ve uygulama: solda adım ya da işlem, sağda sonuç; araya en az 8 piksel.
        const inner = (b: readonly [number, number, number, number]) => b[1] - b[0] - 2 * v.pad - 8;
        const checks = Math.max(...Object.values(s.checks).map((x) => textWidth(x, fs - 1)), textWidth('…', fs - 1));
        for (const l of [s.f1, s.f2]) if (textWidth(l, fs - 1) + checks > inner(v.auth)) problems.push(`${tag} ${l} sığmaz`);
        const perms = Math.max(...Object.values(s.perms).map((x) => textWidth(x, fs - 1)));
        for (const a of Object.values(s.actions)) if (textWidth(a, fs - 1) + perms > inner(v.app)) problems.push(`${tag} ${a} sığmaz`);
        for (const t of [s.auth, ...Object.values(s.login)]) if (textWidth(t, fs) > inner(v.auth)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of [s.app, ...Object.values(s.status)]) if (textWidth(t, fs) > inner(v.app)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.auth, 3) + 4 > v.auth[3]) problems.push(`${tag} giriş sonucu kutunun dışında`);
        if (rowY(v, v.app, 4) + 8 > v.app[3]) problems.push(`${tag} durum kodu kutunun dışında`);
        // İstenen işlemin çerçevesi komşu satıra taşmaz.
        if (fs + 7 > v.lineH) problems.push(`${tag} işlem çerçevesi`);
      }
    expect(problems).toEqual([]);
    expect(KIMLIK_NARROW.height).toBeLessThanOrEqual(290);
  });
});
