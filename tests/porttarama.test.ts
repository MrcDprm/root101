import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { portTaramaLabTexts } from '../src/i18n/porttarama-deney.ts';
import { PORTTARAMA_PARTS } from '../src/components/sahneler/PortTaramaSahnesi.tsx';
import {
  ALL_PARAMS,
  chip,
  DB_PORT,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  otherY,
  outcome,
  PORTS,
  PORTTARAMA_NARROW,
  PORTTARAMA_WIDE,
  portsOf,
  protoOf,
  rowY,
  SCANNER_IP,
  SEND_END,
  TARGET_IP,
  textWidth,
  visible,
  type Box,
  type Params,
  type PortTaramaLayout,
  type Stage,
} from '../src/lib/porttarama.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'tarama', p });
const SAFE_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/;
const ports = (p: Params) => Object.fromEntries(outcome(p).probes.map((x) => [x.port.port, x.state]));

describe('Port tarama benzetimi', () => {
  it('elle: SYN, bağlantı ve UDP; duvarsız, düşüren ve reddeden duvar', () => {
    expect(ports({ scan: 'syn', fw: 'yok' })).toEqual({ 22: 'acik', 23: 'kapali', 80: 'acik', 443: 'acik', 3306: 'acik' });
    expect(ports({ scan: 'syn', fw: 'dusur' })).toEqual({ 22: 'acik', 23: 'filtreli', 80: 'acik', 443: 'acik', 3306: 'filtreli' });
    expect(ports({ scan: 'connect', fw: 'reddet' })).toEqual({ 22: 'acik', 23: 'filtreli', 80: 'acik', 443: 'acik', 3306: 'filtreli' });
    expect(ports({ scan: 'udp', fw: 'yok' })).toEqual({ 53: 'acik', 123: 'kapali', 1194: 'acik-filtreli' });
    expect(ports({ scan: 'udp', fw: 'dusur' })).toEqual({ 53: 'acik', 123: 'acik-filtreli', 1194: 'acik-filtreli' });
    expect(ports({ scan: 'udp', fw: 'reddet' })).toEqual({ 53: 'acik', 123: 'filtreli', 1194: 'acik-filtreli' });
    expect(outcome({ scan: 'syn', fw: 'yok' })).toMatchObject({ waits: 0, connections: 0, leak: true });
    expect(outcome({ scan: 'connect', fw: 'yok' })).toMatchObject({ waits: 0, connections: 4, leak: true });
    expect(outcome({ scan: 'syn', fw: 'dusur' })).toMatchObject({ waits: 2, connections: 0, leak: false });
    expect(outcome({ scan: 'syn', fw: 'reddet' }).waits).toBe(0);
  });

  it('kural: tarama yalnız kendi protokolünü sorar; SYN ile bağlantı aynı durumu verir; duvar yalnız izinsiz portu değiştirir', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      expect(o.probes.map((x) => x.port.proto).every((x) => x === protoOf(p.scan))).toBe(true);
      expect(Object.values(o.count).reduce((a, b) => a + b, 0)).toBe(o.probes.length);
      expect(o.waits).toBe(o.probes.filter((x) => x.answer === 'yok').length);
      // Bağlantı yalnız bağlantı taramasında ve yalnız açık TCP portunda tamamlanır.
      expect(o.connections).toBe(p.scan === 'connect' ? o.count.acik : 0);
      // Sızıntı ve filtreli port hiç birlikte çıkmaz; sahnede aynı yere yazılırlar.
      expect(o.leak && o.count.filtreli + o.count['acik-filtreli'] > 0).toBe(false);
      expect(o.leak).toBe(p.fw === 'yok' && p.scan !== 'udp');
      // TCP'de açık|filtreli yoktur; UDP'de RST yoktur.
      if (protoOf(p.scan) === 'tcp') expect(o.count['acik-filtreli']).toBe(0);
      else expect(o.probes.some((x) => x.answer === 'rst' || x.answer === 'synack')).toBe(false);
      for (const x of o.probes) {
        const free = outcome({ ...p, fw: 'yok' }).probes.find((y) => y.port.port === x.port.port)!;
        if (x.port.allowed) expect(x.state).toBe(free.state);
        if (p.fw !== 'yok' && !x.port.allowed) expect(['filtreli', 'acik-filtreli']).toContain(x.state);
      }
    }
    for (const fw of ['yok', 'dusur', 'reddet'] as const) expect(ports({ scan: 'syn', fw })).toEqual(ports({ scan: 'connect', fw }));
    for (const ip of [SCANNER_IP, TARGET_IP]) expect(ip).toMatch(SAFE_IP);
    expect(PORTS.find((x) => x.port === DB_PORT)?.allowed).toBe(false);
  });

  it('sondalar sırayla gider; cevaplı port aralığın ortasında, cevapsız port sonunda karar bulur', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      let lastSent = 0;
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        expect(v.sent).toBeGreaterThanOrEqual(lastSent);
        lastSent = v.sent;
        o.probes.forEach((x, k) => {
          const s = v.ports[x.port.port];
          if (k >= v.sent) expect(s).toBe('bilinmiyor');
          if (s !== 'bilinmiyor' && s !== 'bekliyor') expect(s).toBe(x.state);
        });
        if (q >= SEND_END) expect(Object.values(v.ports).every((s) => s !== 'bilinmiyor' && s !== 'bekliyor')).toBe(true);
        expect(v.waits).toBeLessThanOrEqual(o.waits);
      }
      expect(visible(full(p), 1).waits).toBe(o.waits);
    }
    const bos = visible({ id: 'x', show: 'bos', p: ALL_PARAMS[0]! }, 1);
    expect([bos.sent, bos.waits, bos.done, Object.values(bos.ports).every((s) => s === 'bilinmiyor')]).toEqual([0, 0, false, true]);
  });

  it('ders adımları: SYN, bağlantı, düşüren duvar ve UDP', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'syn', 'baglanti', 'dusur', 'udp']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).count.acik)).toEqual([4, 4, 3, 1]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ scan: 'udp', fw: 'dusur' }).stages]) {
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

describe('Port tarama dersi', () => {
  const read = (lang: string) =>
    readFileSync(fileURLToPath(new URL(`../icerik/sizma/22-tarama-zafiyet/port-tarama/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; adresler güvenli bloklardan', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of PORTTARAMA_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      // Kaynaklardaki bölüm numaraları, örneğin 5.2.7.1, adres sayılmaz.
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
    const c = outcome({ scan: 'connect', fw: 'yok' });
    expect(t.baglanti!.metin).toContain(`${c.connections} bağlantı`);
    expect(e.baglanti!.metin).toContain(`${c.connections} connections`);
    const d = outcome({ scan: 'syn', fw: 'dusur' });
    expect(t.dusur!.metin).toContain(`${d.waits} zaman aşımı`);
    expect(e.dusur!.metin).toContain(`${d.waits} timeouts`);
    expect(front(tr).cozumluSoru.cevap).toContain(`${d.waits} zaman aşımı`);
    expect(front(en).cozumluSoru.cevap).toContain(`${d.waits} timeouts`);
    expect(d.byState.filtreli).toEqual([23, DB_PORT]);
    // İzin verilen portlar ayar metinlerinde doğru yazılı.
    const allowed = (proto: 'tcp' | 'udp') => portsOf(proto).filter((x) => x.allowed).map((x) => x.port);
    expect(allowed('tcp')).toEqual([22, 80, 443]);
    expect(allowed('udp')).toEqual([53, 1194]);
    for (const lang of LANGS) for (const k of ['ayar-dusur', 'ayar-reddet'] as const) expect(portTaramaLabTexts[lang].steps[k]).toContain('22, 80, 443');
  });

  it('sorularda doğru cevap: RST ile keser, kapalı, ayırt edilemez, zaman aşımı yok', () => {
    for (const [text, answers] of [
      [tr, ['RST gönderip', 'Kapalı;', 'aynı görünür', 'zaman aşımı beklemez']],
      [en, ['sends an RST', 'Closed;', 'look the same', 'waits for no timeout']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('Port tarama deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = portTaramaLabTexts;
    for (const k of ['steps', 'scene', 'controls'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['scans', 'ask', 'answers', 'firewalls', 'states', 'other', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['scans', 'fws'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = portTaramaLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
          if (/(^|\. )[a-zçğıöşü]/.test(r.metin)) problems.push(`${lang} küçük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(portTaramaLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = portTaramaLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const r = renderText(experiment(p).texts[1]!, s.steps, s.names, s.and).metin;
      for (const x of o.probes) expect(r).toContain(String(x.port.port));
      expect(r.includes('Kapalı:')).toBe(o.count.kapali > 0);
      expect(r.includes('Filtreli:')).toBe(o.count.filtreli > 0);
      expect(r.includes('Cevap gelmeyen')).toBe(o.count['acik-filtreli'] > 0);
      expect(r.includes('internetten açık')).toBe(o.leak);
      expect(r.includes(`Cevapsız sonda sayısı ${o.waits}`)).toBe(o.waits > 0);
      expect(r.includes(`Bağlantı ${o.connections} açık portta`)).toBe(p.scan === 'connect');
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint } = portTaramaLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Port tarama sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [PORTTARAMA_WIDE, PORTTARAMA_NARROW] as PortTaramaLayout[])
      for (const lang of LANGS) {
        const s = portTaramaLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['probes', v.probes],
          ['wall', v.wall],
          ['target', v.target],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        // Tarayıcı: başlık, tarama türü, en fazla beş sonda; sonda ve cevap yan yana.
        if (textWidth(s.scanner.replace('{ip}', SCANNER_IP), fs) > inner(v.probes)) problems.push(`${tag} tarayıcı başlığı sığmaz`);
        for (const t of Object.values(s.scans)) if (textWidth(t, fs - 1) > inner(v.probes)) problems.push(`${tag} ${t} sığmaz`);
        for (const p of ALL_PARAMS)
          for (const x of outcome(p).probes) {
            const ask = s.ask[x.port.proto].replace('{p}', String(x.port.port));
            if (textWidth(ask, fs - 2) + textWidth(s.answers[x.answer], fs - 2) + 10 > inner(v.probes)) problems.push(`${tag} ${ask} cevapla çakışır`);
          }
        const most = Math.max(...ALL_PARAMS.map((p) => outcome(p).probes.length));
        if (rowY(v, v.probes, 1 + most) + 4 > v.probes[3]) problems.push(`${tag} sondalar taşar`);
        // Hedef: başlık, duvar satırı, port satırları ve taranmayan protokol.
        if (textWidth(s.target.replace('{ip}', TARGET_IP), fs) > inner(v.target)) problems.push(`${tag} hedef başlığı sığmaz`);
        for (const t of Object.values(s.firewalls)) if (textWidth(t, fs - 2) > inner(v.target)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of Object.values(s.other)) if (textWidth(t, fs - 2) > inner(v.target)) problems.push(`${tag} ${t} sığmaz`);
        const state = Math.max(...Object.values(s.states).map((t) => textWidth(t, fs - 2)));
        for (const port of PORTS) {
          const b = chip(v, 0);
          if (textWidth(`${port.port} ${port.service}`, fs - 2) + state + 20 > b[1] - b[0]) problems.push(`${tag} ${port.port} satıra sığmaz`);
        }
        const rows = Math.max(portsOf('tcp').length, portsOf('udp').length);
        for (let k = 1; k < rows; k++) if (overlap(chip(v, k), chip(v, k - 1))) problems.push(`${tag} ${k}. satır çakışır`);
        if (chip(v, 0)[2] < rowY(v, v.target, 1) + 2) problems.push(`${tag} satırlar duvar yazısına değer`);
        if (otherY(v) + 4 > v.target[3]) problems.push(`${tag} taranmayan satırı taşar`);
        // Sonuç: iki sütun, iki satır.
        const col = (v.result[1] - v.result[0]) / 2 - v.pad;
        const side = `${s.filtered.replace('{f}', '1')} · ${s.openFiltered.replace('{o}', '2')}`;
        for (const t of [s.open.replace('{a}', '4').replace('{k}', '1'), s.waits.replace('{w}', '2'), s.noWait, s.waiting, side, s.leak.replace('{p}', String(DB_PORT)), s.connections.replace('{c}', '4'), s.half])
          if (textWidth(t, fs - 1) > col) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.result, 2) + 4 > v.result[3]) problems.push(`${tag} sonuç taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(PORTTARAMA_NARROW.height).toBeLessThanOrEqual(290);
  });
});
