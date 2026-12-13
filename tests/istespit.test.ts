import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { isTespitLabTexts } from '../src/i18n/istespit-deney.ts';
import { evidenceText, ISTESPIT_PARTS, stateText } from '../src/components/sahneler/IsTespitSahnesi.tsx';
import {
  ACTIVE_PROBES,
  ALL_PARAMS,
  CHANGED_HOST,
  experiment,
  frameAt,
  HOST_END,
  hostRow,
  HOSTS,
  INITIAL_TTL,
  ISTESPIT_NARROW,
  ISTESPIT_WIDE,
  LESSON_STAGES,
  lesson,
  observedOf,
  outcome,
  rowY,
  textWidth,
  ttlGuess,
  visible,
  type Box,
  type IsTespitLayout,
  type Params,
  type Stage,
} from '../src/lib/istespit.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'tespit', p });
const SAFE_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/;
const guesses = (p: Params) => Object.fromEntries(outcome(p).findings.map((f) => [f.host.id, f.guess]));

describe('İşletim sistemi tespiti benzetimi', () => {
  it('elle: gelen TTL, tahmin ve değiştirilen ilk değer', () => {
    expect(HOSTS.map((h) => observedOf(h, 'varsayilan'))).toEqual([58, 122, 254]);
    expect(HOSTS.map((h) => observedOf(h, 'ttl128'))).toEqual([122, 122, 254]);
    expect([ttlGuess(58), ttlGuess(122), ttlGuess(249), ttlGuess(64), ttlGuess(65)]).toEqual(['linux', 'windows', 'ag', 'linux', 'windows']);
    expect(guesses({ method: 'ttl', config: 'varsayilan' })).toEqual({ web: 'linux', dosya: 'windows', yonlendirici: 'ag' });
    expect(guesses({ method: 'ttl', config: 'ttl128' })).toEqual({ web: 'windows', dosya: 'windows', yonlendirici: 'ag' });
    expect(guesses({ method: 'aktif', config: 'ttl128' })).toEqual({ web: 'linux', dosya: 'windows', yonlendirici: 'ag' });
    expect(guesses({ method: 'pasif', config: 'ttl128' })).toEqual({ web: 'linux', dosya: 'windows', yonlendirici: null });
    expect(outcome({ method: 'aktif', config: 'varsayilan' })).toMatchObject({ correct: 3, packets: 48, alarm: true });
    expect(outcome({ method: 'pasif', config: 'varsayilan' })).toMatchObject({ correct: 2, packets: 0, alarm: false });
  });

  it('kural: yalnız TTL tahmini ayardan etkilenir; pasif yöntem paket göndermez ve sessiz hedefi görmez', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect(o.correct + o.wrong.length + o.unseen.length).toBe(HOSTS.length);
      if (p.method !== 'ttl') {
        expect(o.wrong).toEqual([]);
        expect(guesses(p)).toEqual(guesses({ ...p, config: p.config === 'ttl128' ? 'varsayilan' : 'ttl128' }));
      }
      if (p.method === 'pasif') expect(o.unseen.map((f) => f.host.id)).toEqual(HOSTS.filter((h) => !h.talks).map((h) => h.id));
      else expect(o.unseen).toEqual([]);
      expect(o.packets).toBe({ ttl: HOSTS.length, aktif: HOSTS.length * ACTIVE_PROBES, pasif: 0 }[p.method]);
      expect(o.alarm).toBe(p.method === 'aktif');
      // Yanlış tahmin yalnız ilk değeri değiştirilen hedefte olur.
      for (const f of o.wrong) expect(f.host.id).toBe(CHANGED_HOST);
    }
    for (const h of HOSTS) {
      expect(h.ip).toMatch(SAFE_IP);
      expect(ttlGuess(observedOf(h, 'varsayilan'))).toBe(h.os);
      // Gerçekçi atlama sayısı: tamamlanan ilk değer bir sonrakinin altında kalır.
      expect(INITIAL_TTL[h.os] - h.hops).toBeGreaterThan(h.os === 'linux' ? 0 : h.os === 'windows' ? 64 : 128);
    }
  });

  it('hedefler sırayla incelenir: önce kanıt, sonra tahmin; paket sayısı yalnız artar', () => {
    for (const p of ALL_PARAMS) {
      let lastPackets = 0;
      const order = { bekliyor: 0, kanit: 1, tahmin: 2 };
      const last: Record<string, number> = {};
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        expect(v.packets).toBeGreaterThanOrEqual(lastPackets);
        lastPackets = v.packets;
        HOSTS.forEach((h, k) => {
          const now = order[v.hosts[h.id]!];
          expect(now).toBeGreaterThanOrEqual(last[h.id] ?? 0);
          last[h.id] = now;
          // Bir hedef, öncekinden önce tahmin edilmez.
          if (k > 0 && now === 2) expect(v.hosts[HOSTS[k - 1]!.id]).toBe('tahmin');
        });
        if (q >= HOST_END) expect(Object.values(v.hosts).every((s) => s === 'tahmin')).toBe(true);
      }
      expect(visible(full(p), 1).packets).toBe(outcome(p).packets);
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.packets, bos.done, Object.values(bos.hosts).every((s) => s === 'bekliyor')]).toEqual([0, false, true]);
  });

  it('ders adımları: TTL, değişen TTL, aktif ve pasif', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'ttl', 'ttl-degisti', 'aktif', 'pasif']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).correct)).toEqual([3, 2, 3, 2]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ method: 'pasif', config: 'varsayilan' }).stages]) {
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

describe('İşletim sistemi tespiti dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/22-tarama-zafiyet/isletim-sistemi-tespiti/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; adresler güvenli bloklardan', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of ISTESPIT_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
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
    const [web, dosya, router] = HOSTS.map((h) => observedOf(h, 'varsayilan'));
    for (const x of [web, dosya, router]) {
      expect(t.ttl!.metin).toContain(String(x));
      expect(e.ttl!.metin).toContain(String(x));
    }
    expect(t['ttl-degisti']!.metin).toContain(String(observedOf(HOSTS[0]!, 'ttl128')));
    const a = outcome({ method: 'aktif', config: 'ttl128' });
    expect(t.aktif!.metin).toContain(`toplam ${a.packets} paket`);
    expect(e.aktif!.metin).toContain(`${a.packets} packets in all`);
    const ps = outcome({ method: 'pasif', config: 'ttl128' });
    expect(t.pasif!.metin).toContain(`${ps.correct} hedef tanınır`);
    expect(e.pasif!.metin).toContain(`${ps.correct} targets are recognised`);
    expect(t.kurulum!.metin).toContain(`${HOSTS[0]!.hops}, yönlendirici ${HOSTS[2]!.hops} atlama`);
    expect(front(tr).cozumluSoru.cevap).toContain(`${HOSTS[0]!.hops} atlama`);
    expect(front(en).cozumluSoru.cevap).toContain(`${HOSTS[0]!.hops} hops`);
    expect(ttlGuess(249)).toBe('ag');
  });

  it('sorularda doğru cevap: 255 ve 6 atlama, ilk değer değişti, olağan dışı sonda, konuşan hedef', () => {
    for (const [text, answers] of [
      [tr, ['255 ve 6 atlama', 'değiştirdiyse', 'saldırı tespit', 'konuşan hedefleri']],
      [en, ['255 and 6 hops', 'has changed', 'intrusion detection', 'targets that talk']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('İşletim sistemi tespiti deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = isTespitLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['methods', 'families', 'evidence', 'states', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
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
          const s = isTespitLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
          if (/(^|\. )[a-zçğıöşü]/.test(r.metin)) problems.push(`${lang} küçük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(isTespitLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = isTespitLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      expect(r).toContain(`Doğru tahmin sayısı ${o.correct}`);
      if (p.method === 'ttl') for (const f of o.findings) expect(r).toContain(`gelen TTL ${f.observed}`);
      expect(r.includes('aslında Linux')).toBe(o.wrong.length > 0);
      expect(r.includes('pencere boyu')).toBe(p.method !== 'ttl' && p.config === 'ttl128');
      expect(r.includes('Yönlendirici izleme')).toBe(o.unseen.length > 0);
      expect(r.includes(`Hedeflere ${o.packets} paket`)).toBe(o.packets > 0);
      expect(r.includes('saldırı tespit')).toBe(o.alarm);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = isTespitLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('İşletim sistemi tespiti sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı satırına sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [ISTESPIT_WIDE, ISTESPIT_NARROW] as IsTespitLayout[])
      for (const lang of LANGS) {
        const s = isTespitLabTexts[lang].scene;
        const names = isTespitLabTexts[lang].names as Record<string, string>;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['hosts', v.hosts],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        if (overlap(v.hosts, v.result)) problems.push(`${tag} kutular üst üste`);
        for (const t of [s.hosts, ...Object.values(s.methods)]) if (textWidth(t, fs) > v.hosts[1] - v.hosts[0] - 2 * v.pad) problems.push(`${tag} ${t} sığmaz`);
        HOSTS.forEach((_, k) => {
          const b = hostRow(v, k);
          if (b[3] + 4 > v.hosts[3]) problems.push(`${tag} ${k}. satır taşar`);
          if (k > 0 && overlap(b, hostRow(v, k - 1))) problems.push(`${tag} ${k}. satır çakışır`);
        });
        if (hostRow(v, 0)[2] < rowY(v, v.hosts, 0) + 2) problems.push(`${tag} satırlar başlığa değer`);
        // Her satırda solda ad ve adres ya da kanıt, sağda tahmin ya da durum; araları açık kalır.
        const w = hostRow(v, 0)[1] - hostRow(v, 0)[0] - 12 - v.icon - 8;
        for (const p of ALL_PARAMS)
          for (const f of outcome(p).findings) {
            const title = textWidth(`${names[f.host.id]} `, fs - 1) + textWidth(f.host.ip, fs - 2);
            const guess = textWidth(f.guess ? s.families[f.guess] : s.unknown, fs - 1);
            if (title + guess + 12 > w) problems.push(`${tag} ${f.host.id} ad ve tahmin çakışır`);
            const ev = textWidth(evidenceText(f, p.method, s), fs - 2);
            const st = textWidth(stateText(f, s), fs - 2);
            if (ev + st + 12 > w) problems.push(`${tag} ${f.host.id} kanıt ve durum çakışır`);
          }
        // Sonuç: iki sütun, iki satır.
        const col = (v.result[1] - v.result[0]) / 2 - v.pad;
        for (const t of [s.correct.replace('{n}', '3').replace('{t}', '3'), s.wrong.replace('{w}', '1'), s.packets.replace('{k}', '48'), s.noPackets, s.alarm, s.waiting])
          if (textWidth(t, fs - 1) > col) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.result, 2) + 4 > v.result[3]) problems.push(`${tag} sonuç taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(ISTESPIT_NARROW.height).toBeLessThanOrEqual(290);
  });
});
