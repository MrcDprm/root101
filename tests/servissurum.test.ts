import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { servisSurumLabTexts } from '../src/i18n/servissurum-deney.ts';
import { lineText, SERVISSURUM_PARTS, stateOf } from '../src/components/sahneler/ServisSurumSahnesi.tsx';
import {
  ALL_PARAMS,
  card,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  LINE_END,
  outcome,
  productOf,
  rowY,
  SERVICES,
  SERVISSURUM_NARROW,
  SERVISSURUM_WIDE,
  TARGET_IP,
  textWidth,
  visible,
  type Box,
  type Params,
  type ServisSurumLayout,
  type Stage,
} from '../src/lib/servissurum.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'tespit', p });
const SAFE_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/;
const found = (p: Params) => Object.fromEntries(outcome(p).findings.map((f) => [f.service.port, [f.found, f.version]]));

describe('Servis ve sürüm tespiti benzetimi', () => {
  it('elle: port tablosu, karşılama satırı, sondalar ve gizli sürüm', () => {
    expect(found({ method: 'port', config: 'acik' })).toEqual({ 21: ['ftp', null], 22: ['ssh', null], 80: ['http', null], 8080: ['http-proxy', null] });
    expect(found({ method: 'banner', config: 'acik' })).toEqual({ 21: ['ftp', '3.0.3'], 22: ['ssh', '8.9p1'], 80: [null, null], 8080: ['ssh', '8.9p1'] });
    expect(found({ method: 'sonda', config: 'acik' })).toEqual({ 21: ['ftp', '3.0.3'], 22: ['ssh', '8.9p1'], 80: ['http', '1.18.0'], 8080: ['ssh', '8.9p1'] });
    expect(found({ method: 'sonda', config: 'gizli' })).toEqual({ 21: ['ftp', null], 22: ['ssh', '8.9p1'], 80: ['http', null], 8080: ['ssh', '8.9p1'] });
    expect(outcome({ method: 'port', config: 'acik' })).toMatchObject({ correct: 3, versions: 0, connections: 0 });
    expect(outcome({ method: 'banner', config: 'acik' })).toMatchObject({ correct: 3, versions: 3, connections: 4 });
    expect(outcome({ method: 'sonda', config: 'acik' })).toMatchObject({ correct: 4, versions: 4, connections: 5 });
    expect(outcome({ method: 'sonda', config: 'gizli' })).toMatchObject({ correct: 4, versions: 2, connections: 5 });
  });

  it('kural: port tablosu bağlanmaz ve sürüm bilmez; ayar yalnız gizlenebilen sürümü değiştirir; bağlanınca servis hep doğru', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect(o.findings).toHaveLength(SERVICES.length);
      if (p.method === 'port') {
        expect([o.connections, o.versions]).toEqual([0, 0]);
        expect(o).toEqual(outcome({ method: 'port', config: p.config === 'acik' ? 'gizli' : 'acik' }));
      } else {
        expect(o.wrong).toEqual([]);
        expect(o.connections).toBe(SERVICES.length + (p.method === 'sonda' ? SERVICES.filter((s) => !s.speaksFirst).length : 0));
      }
      for (const f of o.findings) {
        if (f.version !== null) expect(f.found).toBe(f.service.real);
        if (f.hidden) expect([p.config, f.service.hideable, f.version]).toEqual(['gizli', true, null]);
        // Gelen satırda sürüm görünüyorsa sürüm bulunur.
        const reply = o.lines.find((l) => l.port === f.service.port && l.kind === 'gelen');
        if (reply) expect(reply.text.includes(f.service.version)).toBe(f.version !== null);
      }
      expect(o.wrong.length + o.correct + o.findings.filter((f) => f.found === null).length).toBe(SERVICES.length);
    }
    expect(TARGET_IP).toMatch(SAFE_IP);
  });

  it('satırlar sırayla yazılır; kart portun son satırından sonra dolar; sonuç en sonda', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      let last = 0;
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        expect(v.shown).toBeGreaterThanOrEqual(last);
        last = v.shown;
        for (const s of SERVICES) {
          const lastLine = o.lines.map((l) => l.port).lastIndexOf(s.port);
          expect(v.decided[s.port]).toBe(v.shown > lastLine);
        }
        if (q >= LINE_END) expect(v.shown).toBe(o.lines.length);
        if (v.done) expect(q).toBe(1);
      }
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.shown, bos.done, Object.values(bos.decided).some(Boolean)]).toEqual([0, false, false]);
  });

  it('ders adımları: port tablosu, karşılama satırı, sondalar ve gizli sürüm', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'port', 'banner', 'sonda', 'gizli']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).versions)).toEqual([0, 3, 4, 2]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ method: 'banner', config: 'gizli' }).stages]) {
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

describe('Servis ve sürüm tespiti dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/22-tarama-zafiyet/servis-surum-tespiti/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; adresler güvenli bloklardan', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of SERVISSURUM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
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
    const b = outcome({ method: 'banner', config: 'acik' });
    const s = outcome({ method: 'sonda', config: 'acik' });
    const g = outcome({ method: 'sonda', config: 'gizli' });
    expect(t.banner!.metin).toContain(`${b.connections} bağlantı açılır ve ${b.correct} servis`);
    expect(e.banner!.metin).toContain(`${b.connections} connections are opened to the target and ${b.correct} services`);
    expect(t.sonda!.metin).toContain(`${s.connections} bağlantı`);
    expect(e.sonda!.metin).toContain(`${s.connections} connections`);
    expect(t.gizli!.metin).toContain(`${g.versions} portun sürümü`);
    expect(e.gizli!.metin).toContain(`only ${g.versions} ports`);
    for (const x of SERVICES) expect(t.sonda!.metin + t.banner!.metin).toContain(productOf(x).replace('vsftpd', 'vsFTPd'));
    expect(front(tr).cozumluSoru.cevap).toContain(`${b.connections} bağlantıyla ${b.correct} servisi`);
    expect(front(tr).cozumluSoru.cevap).toContain(`${s.connections} bağlantıyla`);
    expect(front(en).cozumluSoru.cevap).toContain(`finds ${b.correct} services with ${b.connections} connections`);
  });

  it('sorularda doğru cevap: gelenek, istemci konuşur, sürüm görünmez, girdisidir', () => {
    for (const [text, answers] of [
      [tr, ['yalnız bir gelenektir', 'önce istemci konuşur', 'sürüm görünmez', 'girdisidir']],
      [en, ['only a convention', 'the client speaks first', 'version is not shown', 'the input of vulnerability scanning']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Servis ve sürüm tespiti deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = servisSurumLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['methods', 'states', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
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
          const s = servisSurumLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
          if (/(^|\. )[a-zçğıöşü]/.test(r.metin)) problems.push(`${lang} küçük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(servisSurumLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = servisSurumLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      expect(r).toContain(`Doğru bulunan servis sayısı ${o.correct}`);
      expect(r.includes('8080 için tahmin http-proxy')).toBe(o.wrong.length > 0);
      expect(r.includes('hiçbir şey söylemez')).toBe(o.findings.some((f) => f.found === null));
      expect(r.includes(`Sürümü bilinen port sayısı ${o.versions}`)).toBe(o.versions > 0);
      for (const f of o.findings) if (f.version) expect(r).toContain(productOf(f.service));
      expect(r.includes('Ayarla gizlenen')).toBe(o.findings.some((f) => f.hidden));
      expect(r.includes(`Hedefe ${o.connections} bağlantı`)).toBe(o.connections > 0);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = servisSurumLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
    // Servislerin sahnede yazan cevapları da aynı kurala uyar.
    expect(SERVICES.flatMap((x) => Object.values(x.reply)).filter((x) => STYLE.test(x))).toEqual([]);
  });
});

describe('Servis ve sürüm tespiti sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [SERVISSURUM_WIDE, SERVISSURUM_NARROW] as ServisSurumLayout[])
      for (const lang of LANGS) {
        const s = servisSurumLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['screen', v.screen],
          ['inventory', v.inventory],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Ekran: başlık ve en kalabalık konuşma.
        for (const t of [s.screen, ...Object.values(s.methods)]) if (textWidth(t, fs) > inner(v.screen)) problems.push(`${tag} ${t} sığmaz`);
        for (const p of ALL_PARAMS) for (const l of outcome(p).lines) if (textWidth(lineText(l, s.silent), fs - 2) > inner(v.screen)) problems.push(`${tag} ${lineText(l, s.silent)} sığmaz`);
        const most = Math.max(...ALL_PARAMS.map((p) => outcome(p).lines.length));
        if (rowY(v, v.screen, most) + 4 > v.screen[3]) problems.push(`${tag} ekran taşar`);
        // Envanter: başlık ve dört kart; her kartta servis, sürüm ve durum.
        if (textWidth(s.inventory, fs) > inner(v.inventory)) problems.push(`${tag} envanter başlığı sığmaz`);
        SERVICES.forEach((_, k) => {
          const b = card(v, k);
          if (b[3] + 4 > v.inventory[3]) problems.push(`${tag} ${k}. kart taşar`);
          if (k > 0 && overlap(b, card(v, k - 1))) problems.push(`${tag} ${k}. kart çakışır`);
        });
        if (card(v, 0)[2] < rowY(v, v.inventory, 0) + 2) problems.push(`${tag} kartlar başlığa değer`);
        const w = card(v, 0)[1] - card(v, 0)[0];
        for (const p of ALL_PARAMS)
          for (const f of outcome(p).findings) {
            if (textWidth(`${f.service.port} ${f.found ?? s.unknown}`, fs - 2) + 16 > w) problems.push(`${tag} ${f.service.port} servisi sığmaz`);
            const ver = f.version ? productOf(f.service) : s.noVersion;
            if (textWidth(ver, fs - 2) + textWidth(s.states[stateOf(f)], fs - 2) + 22 > w) problems.push(`${tag} ${f.service.port} sürüm ve durum çakışır`);
          }
        // Sonuç: iki sütun, iki satır.
        const col = (v.result[1] - v.result[0]) / 2 - v.pad;
        for (const t of [s.correct.replace('{n}', '4').replace('{t}', '4'), s.wrong.replace('{w}', '1'), s.versions.replace('{v}', '4').replace('{t}', '4'), s.connections.replace('{c}', '5'), s.noConnection, s.waiting])
          if (textWidth(t, fs - 1) > col) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.result, 2) + 4 > v.result[3]) problems.push(`${tag} sonuç taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(SERVISSURUM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
