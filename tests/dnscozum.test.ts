import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderText } from '../src/lib/deney.ts';
import { dnsCozumLabTexts } from '../src/i18n/dnscozum-deney.ts';
import { DNSCOZUM_PARTS } from '../src/components/sahneler/DnsCozumSahnesi.tsx';
import {
  ADDRESS,
  ALL_PARAMS,
  ANSWER_IP,
  addressY,
  DNSCOZUM_NARROW,
  DNSCOZUM_WIDE,
  ELAPSED,
  experiment,
  frameAt,
  LESSON_STAGES,
  lesson,
  link,
  nameY,
  NODES,
  outcome,
  QNAME,
  RECORD,
  RECORDS,
  rowY,
  RTT,
  SECONDS,
  SEND_END,
  SERVERS,
  TRAVEL,
  textWidth,
  visible,
  type Box,
  type DnsCozumLayout,
  type Params,
  type Stage,
} from '../src/lib/dnscozum.ts';

const STYLE = /[()"“”«»âÂîÎûÛ]/;
const LANGS = ['tr', 'en'] as const;
const full = (p: Params): Stage => ({ id: 'x', show: 'sorgu', p });
// Belgeleme blokları, RFC 5737, ya da ev ağı, RFC 1918.
const SAFE_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$|^192\.168\.\d{1,3}\.\d{1,3}$/;

describe('DNS çözümlemesi benzetimi', () => {
  it('elle: boş önbellek, 1 dakika, 10 dakika, 36 saat ve olmayan ad', () => {
    const bos = outcome({ gecen: 'hic', ad: 'var' });
    expect(bos).toMatchObject({ start: 'kok', found: true, ms: 90, outside: 3, expired: [] });
    expect(bos.msgs.map((m) => `${m.from}>${m.to}:${m.kind}`)).toEqual([
      'istemci>cozumleyici:sorgu',
      'cozumleyici>kok:sorgu',
      'kok>cozumleyici:yonlendirme',
      'cozumleyici>tld:sorgu',
      'tld>cozumleyici:yonlendirme',
      'cozumleyici>yetkili:sorgu',
      'yetkili>cozumleyici:cevap',
      'cozumleyici>istemci:cevap',
    ]);
    expect(bos.msgs.flatMap((m) => (m.adds ? [m.adds] : []))).toEqual(['com', 'alan', 'www']);
    expect(outcome({ gecen: '1dk', ad: 'var' })).toMatchObject({ start: 'onbellek', ms: 10, outside: 0, expired: [] });
    expect(outcome({ gecen: '1dk', ad: 'var' }).msgs).toHaveLength(2);
    expect(outcome({ gecen: '1dk', ad: 'var' }).before.find((c) => c.key === 'www')?.left).toBe(240);
    expect(outcome({ gecen: '10dk', ad: 'var' })).toMatchObject({ start: 'yetkili', ms: 50, outside: 1, expired: ['www'] });
    expect(outcome({ gecen: '36sa', ad: 'var' })).toMatchObject({ start: 'tld', ms: 75, outside: 2, expired: ['alan', 'www'] });
    expect(outcome({ gecen: '36sa', ad: 'var' }).msgs).toHaveLength(6);
    expect(outcome({ gecen: '36sa', ad: 'var' }).before.find((c) => c.key === 'com')?.left).toBe(43200);
    const yok = outcome({ gecen: '1dk', ad: 'yok' });
    expect(yok).toMatchObject({ start: 'yetkili', found: false, ms: 50, outside: 1 });
    expect(yok.msgs.at(-2)).toMatchObject({ from: 'yetkili', kind: 'yok', label: 'NXDOMAIN', adds: 'eski' });
  });

  it('kural: geçerli kayıt bir basamağı atlatır; süre her basamağın gidiş dönüşünün toplamı', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const e = SECONDS[p.gecen];
      const valid = (k: 'com' | 'alan' | 'www') => e !== null && RECORD[k].ttl > e;
      // Cevap önbellekte yalnız aynı ad sorulduğunda olur; olmayan adın cevabı önceki çözümlemede gelmedi.
      const expected = p.ad === 'var' && valid('www') ? 'onbellek' : valid('alan') ? 'yetkili' : valid('com') ? 'tld' : 'kok';
      expect(o.start, JSON.stringify(p)).toBe(expected);
      const asked = SERVERS.filter((s) => o.msgs.some((m) => m.to === s));
      expect(asked).toEqual(o.start === 'onbellek' ? [] : SERVERS.slice(SERVERS.indexOf(o.start)));
      expect(o.ms).toBe(RTT.istemci + asked.reduce((t, s) => t + RTT[s], 0));
      expect(o.outside).toBe(asked.length);
      expect(o.msgs).toHaveLength(2 + 2 * asked.length);
      // Her soruyu aynı sunucudan bir cevap izler; istemciye giden son mesaj yetkili sunucunun verdiği cevaptır.
      o.msgs.forEach((m, k) => {
        if (k > 0 && m.from === 'cozumleyici' && m.to !== 'istemci') expect(o.msgs[k + 1]).toMatchObject({ from: m.to, to: 'cozumleyici' });
      });
      expect(o.msgs.at(-1)).toMatchObject({ from: 'cozumleyici', to: 'istemci', kind: o.found ? 'cevap' : 'yok' });
      expect(o.found).toBe(p.ad === 'var');
      expect(o.name).toBe(QNAME[p.ad]);
      expect(o.expired).toEqual(o.before.filter((c) => c.left <= 0).map((c) => c.key));
      // Bir kayıt yalnız geçerli değilse yeniden gelir.
      for (const m of o.msgs) if (m.adds) expect(o.before.some((c) => c.key === m.adds && c.left > 0)).toBe(false);
    }
    // TTL'ler sıralı: üst basamak daha uzun yaşar, böylece her ayar farklı bir basamaktan başlar.
    expect(RECORD.com.ttl).toBeGreaterThan(RECORD.alan.ttl);
    expect(RECORD.alan.ttl).toBeGreaterThan(RECORD.www.ttl);
    expect(new Set(ELAPSED.map((gecen) => outcome({ gecen, ad: 'var' }).start)).size).toBe(ELAPSED.length);
    for (const ip of [...Object.values(ADDRESS), ANSWER_IP]) expect(ip).toMatch(SAFE_IP);
  });

  it('mesajlar sırayla gider; kayıt cevap varınca önbelleğe girer; sonuç en sonda', () => {
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      let lastArrived = 0;
      for (let i = 0; i <= 400; i++) {
        const q = i / 400;
        const v = visible(full(p), q);
        expect(v.arrived).toBeLessThanOrEqual(v.started);
        expect(v.arrived).toBeGreaterThanOrEqual(lastArrived);
        lastArrived = v.arrived;
        expect(v.travel).toBeGreaterThanOrEqual(0);
        expect(v.travel).toBeLessThanOrEqual(1);
        const added = new Set(o.msgs.slice(0, v.arrived).flatMap((m) => (m.adds ? [m.adds] : [])));
        for (const r of v.rows) if (r?.state === 'yeni') expect(added.has(r.key)).toBe(true);
        for (const k of added) expect(v.rows.find((r) => r?.key === k)?.state).toBe('yeni');
        if (q >= SEND_END) expect(v.arrived).toBe(o.msgs.length);
        expect(v.done).toBe(q >= 1);
      }
      // Mesaj gönderildiği anda değil, yolu bitince varır; o ana kadar nokta yoldadır.
      const slot = SEND_END / o.msgs.length;
      o.msgs.forEach((_, k) => {
        const sent = visible(full(p), k * slot + 1e-6);
        expect([sent.started, sent.arrived, sent.current]).toEqual([k + 1, k, k]);
        expect(sent.travel).toBeLessThan(0.01);
        const midway = visible(full(p), (k + TRAVEL / 2) * slot);
        expect([midway.arrived, Math.round(midway.travel * 100)]).toEqual([k, 50]);
        expect(visible(full(p), (k + TRAVEL) * slot + 1e-6).arrived).toBe(k + 1);
      });
      // Satırların yeri hiç değişmez: önceden olan ve gelecek her kayıt kendi sırasında.
      const keys = visible(full(p), 1).rows.map((r) => r?.key);
      expect(keys).toEqual(RECORDS.filter((k) => o.before.some((c) => c.key === k) || o.msgs.some((m) => m.adds === k)));
    }
    const bos = visible({ id: 'x', show: 'hazir', p: { gecen: '10dk', ad: 'var' } }, 1);
    expect([bos.started, bos.done, bos.rows.map((r) => r?.state)]).toEqual([0, false, ['gecerli', 'gecerli', 'doldu']]);
    expect(visible({ id: 'x', show: 'hazir', p: ALL_PARAMS[0]! }, 1).rows.every((r) => r === null)).toBe(true);
  });

  it('ders adımları: boş önbellek, önbellekten cevap, süresi dolan cevap ve olmayan ad', () => {
    expect(LESSON_STAGES.map((s) => s.id)).toEqual(['kurulum', 'bos', 'onbellek', 'suresi-dolan', 'olmayan']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).start)).toEqual(['kok', 'onbellek', 'yetkili', 'yetkili']);
    expect(LESSON_STAGES.slice(1).map((s) => outcome(s.p).msgs.length)).toEqual([8, 2, 4, 4]);
  });

  it('zaman çizelgesi: kurulumda sahne tamdır; her adımda yalnız ileri gider ve adım sonunda biter', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    expect(frameAt(LESSON_STAGES, 0).q).toBe(1);
    for (const stages of [LESSON_STAGES, experiment({ gecen: '36sa', ad: 'yok' }).stages]) {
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

describe('DNS dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/07-uygulama/dns/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');
  type Front = { adimlar: Record<string, { metin: string }>; sorular: { secenekler: string[]; dogru: number }[]; cozumluSoru: { cevap: string; adimlar: string[] } };
  const front = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;

  it('mdx her adımı ve her parçayı anlatır; adresler güvenli bloklardan', () => {
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of DNSCOZUM_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
      for (const ip of text.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? []) expect(ip).toMatch(SAFE_IP);
    }
  });

  it('ders metinlerinde cümle küçük harfle başlamaz', () => {
    for (const text of [tr, en]) {
      // Kaynak adları olduğu gibi yazılır, 8. baskı gibi; onlar denetlenmez.
      const body = text.slice(text.indexOf('\ncozumluSoru:'), text.indexOf('\nkaynaklar:')) + text.slice(text.indexOf('\ncihazlar:'));
      const lines = body.split('\n').map((l) => l.replace(/^\s*(-\s+)?([\w-]+:\s*)?/, '')).filter(Boolean);
      // com ve eski.example.com gibi adlar küçük harfle yazılır.
      for (const l of lines) expect(/(^|\. )(?!com\b|eski\.|example\.|www\.)[a-zçğıöşü]/.test(l), l).toBe(false);
    }
  });

  it('adım metinleri ve çözümlü soru benzetimden gelir', () => {
    const t = front(tr).adimlar;
    const e = front(en).adimlar;
    const bos = outcome({ gecen: 'hic', ad: 'var' });
    expect(t.bos!.metin).toContain(`${bos.msgs.length} mesaj ve ${bos.ms} ms`);
    expect(e.bos!.metin).toContain(`${bos.msgs.length} messages and ${bos.ms} ms`);
    expect(t.bos!.metin).toContain(ANSWER_IP);
    const cached = outcome({ gecen: '1dk', ad: 'var' });
    const left = cached.before.find((c) => c.key === 'www')!.left;
    expect(t.onbellek!.metin).toContain(`${left} saniye kaldı`);
    expect(e.onbellek!.metin).toContain(`${left} seconds are left`);
    expect(t.onbellek!.metin).toContain(`${cached.msgs.length} mesaj ve ${cached.ms} ms`);
    const stale = outcome({ gecen: '10dk', ad: 'var' });
    expect(t['suresi-dolan']!.metin).toContain(`${stale.msgs.length} mesaj ve ${stale.ms} ms`);
    expect(e['suresi-dolan']!.metin).toContain(`${stale.msgs.length} messages and ${stale.ms} ms`);
    expect(t.olmayan!.metin).toContain(`${RECORD.eski.ttl} saniye`);
    expect(e.olmayan!.metin).toContain(`${RECORD.eski.ttl} seconds`);
    const old = outcome({ gecen: '36sa', ad: 'var' });
    const com = old.before.find((c) => c.key === 'com')!.left;
    expect(front(tr).cozumluSoru.adimlar.join(' ')).toContain(`${SECONDS['36sa']} saniye`);
    expect(front(tr).cozumluSoru.adimlar.join(' ')).toContain(`${com} saniye`);
    expect(front(tr).cozumluSoru.cevap).toContain(`${old.msgs.length} mesaj gider, ${old.outside}'si dışarıya`);
    expect(front(en).cozumluSoru.cevap).toContain(`${old.msgs.length} messages are sent and ${old.outside} of them`);
    for (const k of ['com', 'alan', 'www'] as const) expect(tr).toContain(`${RECORD[k].text.split(' ').slice(0, 2).join(' ')} için ${RECORD[k].ttl}`);
  });

  it('sorularda doğru cevap: yönlendirme, önbellek süresi, olumsuz cevap, özyinelemeli sorgu', () => {
    for (const [text, answers] of [
      [tr, ["com'un ad sunucularını", 'kaç saniye tutulabileceğini', 'SOA kaydından', 'cevabın tamamını']],
      [en, ['name servers of com', 'may be kept in a cache', 'SOA record', 'full answer']],
    ] as const) {
      const qs = front(text).sorular;
      expect(qs).toHaveLength(answers.length);
      qs.forEach((q, i) => expect(q.secenekler[q.dogru], `${i}`).toContain(answers[i]!));
    }
  });
});

describe('DNS deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = dnsCozumLabTexts;
    for (const k of ['steps', 'scene', 'controls', 'names'] as const) expect(keysOf(b[k])).toEqual(keysOf(a[k]));
    for (const k of ['nodes', 'foot'] as const) expect(keysOf(b.scene[k])).toEqual(keysOf(a.scene[k]));
    for (const k of ['gecenler', 'adlar'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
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
          const s = dnsCozumLabTexts[lang];
          const r = renderText(x, s.steps, s.names, s.and);
          for (const out of [r.baslik, r.metin]) if (!out || /\{\w+\}|@|\||undefined|NaN/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
          if (lang === 'en' && /[a-z,;] The\b/.test(r.metin)) problems.push(`en büyük harf: ${r.metin}`);
          if (/(^|\. )(?!com\b|example\.|www\.)[a-zçğıöşü]/.test(r.metin)) problems.push(`${lang} küçük harf: ${r.metin}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(dnsCozumLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    const s = dnsCozumLabTexts.tr;
    for (const p of ALL_PARAMS) {
      const o = outcome(p);
      const lab = experiment(p);
      const ready = renderText(lab.texts[0]!, s.steps, s.names, s.and).metin;
      expect(ready).toContain(o.name);
      for (const k of o.expired) expect(ready).toContain(s.names[`kayit-${k}` as keyof typeof s.names]);
      expect(ready.includes('Süresi dolan')).toBe(o.expired.length > 0);
      expect(ready.includes('Süresi dolan kayıtlar')).toBe(o.expired.length > 1);
      const r = renderText(lab.texts[1]!, s.steps, s.names, s.and);
      expect(r.baslik).toBe(s.steps[`b-${o.start}`]);
      expect(r.metin).toContain(`${o.msgs.length} mesaj ve ${o.ms} ms`);
      expect(r.metin.includes('NXDOMAIN')).toBe(!o.found);
      expect(r.metin.includes(ANSWER_IP)).toBe(o.found);
      expect(r.metin.includes(`dışarıya ${o.outside} sorgu`)).toBe(o.outside > 0);
      if (o.start === 'onbellek') expect(r.metin).toContain(`${o.before.find((c) => c.key === 'www')!.left} saniye`);
      // Saklama süresi cevabın kendi TTL'sidir: adres 300, olumsuz cevap 3600 saniye.
      if (!o.found) expect(r.metin).toContain(`${RECORD.eski.ttl} saniye saklar`);
      else if (o.start !== 'onbellek') expect(r.metin).toContain(`${RECORD.www.ttl} saniye saklar`);
      // İngilizcede tekil ve çoğul: 1 query goes, 2 queries go; 1 record, 2 records.
      const e = dnsCozumLabTexts.en;
      const readyEn = renderText(lab.texts[0]!, e.steps, e.names, e.and).metin;
      const en = renderText(lab.texts[1]!, e.steps, e.names, e.and).metin;
      expect(en).toContain(`${o.msgs.length} messages and ${o.ms} ms`);
      expect(en).toContain(o.outside === 0 ? 'no query goes outside' : o.outside === 1 ? '1 query goes outside' : `${o.outside} queries go outside`);
      expect(readyEn.includes('Expired records')).toBe(o.expired.length > 1);
      expect(readyEn.includes('Expired record:')).toBe(o.expired.length === 1);
      for (const t of [readyEn, en]) expect(t).not.toMatch(/\b1 (queries|messages|records|seconds)\b/);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene, hint, names } = dnsCozumLabTexts[lang];
      const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)));
      expect([hint, ...flat(c), ...flat(scene), ...flat(names), ...RECORDS.map((k) => RECORD[k].text)].filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('DNS sahnesi', () => {
  it('kutular sahnede, üst üste binmiyor; her yazı kutusuna sığıyor', () => {
    const problems: string[] = [];
    const overlap = (a: Box, b: Box) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
    for (const v of [DNSCOZUM_WIDE, DNSCOZUM_NARROW] as DnsCozumLayout[])
      for (const lang of LANGS) {
        const s = dnsCozumLabTexts[lang].scene;
        const fs = v.font;
        const tag = `${lang} ${v.width}`;
        const boxes: [string, Box][] = [
          ['net', v.net],
          ['cache', v.cache],
          ['result', v.result],
        ];
        for (const [n, b] of boxes) if (b[0] < 0 || b[1] > v.width || b[2] < 0 || b[3] > v.footY - fs) problems.push(`${tag} ${n} sahnede değil`);
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i]![1], boxes[j]![1])) problems.push(`${tag} ${boxes[i]![0]} ${boxes[j]![0]} üst üste`);
        // Cihazlar ağ kutusunda, durum satırının altında ve birbirine değmiyor; ad ve adres kutuya sığıyor.
        const statusY = rowY(v, v.net, 0);
        for (const n of NODES) {
          const b = v.nodes[n];
          if (b[0] < v.net[0] + 4 || b[1] > v.net[1] - 4 || b[2] < statusY + 6 || b[3] > v.net[3] - 4) problems.push(`${tag} ${n} ağ kutusunda değil`);
          if (textWidth(s.nodes[n], fs) + 8 > b[1] - b[0]) problems.push(`${tag} ${s.nodes[n]} sığmaz`);
          if (textWidth(ADDRESS[n], fs - 2) + 8 > b[1] - b[0]) problems.push(`${tag} ${ADDRESS[n]} sığmaz`);
          if (nameY(b) - fs < b[2] || addressY(v, b) + 3 > b[3]) problems.push(`${tag} ${n} yazıları taşar`);
          for (const m of NODES) if (m !== n && overlap(b, v.nodes[m])) problems.push(`${tag} ${n} ${m} üst üste`);
        }
        // Çizgiler soldan sağa gider ve aradan geçtiği cihaza değmez.
        for (const sv of SERVERS) {
          const [x1, , x2] = link(v, 'cozumleyici', sv);
          if (x2 - x1 < 30) problems.push(`${tag} ${sv} çizgisi kısa`);
        }
        const [a1, , a2] = link(v, 'istemci', 'cozumleyici');
        if (a2 - a1 < 30) problems.push(`${tag} istemci çizgisi kısa`);
        // Durum satırı: en uzun mesaj ve bekleme yazısı.
        const inner = (b: Box) => b[1] - b[0] - 2 * v.pad;
        for (const p of ALL_PARAMS) {
          const o = outcome(p);
          o.msgs.forEach((m, k) => {
            const t = `${k + 1} ${s.nodes[m.from]} → ${s.nodes[m.to]}: ${m.label}`;
            if (textWidth(t, fs - 1) > inner(v.net)) problems.push(`${tag} ${t} sığmaz`);
          });
          const idle = s.idle.replace('{ad}', o.name);
          if (textWidth(idle, fs - 1) > inner(v.net)) problems.push(`${tag} ${idle} sığmaz`);
          // Önbellek: kayıt ve TTL yan yana.
          for (const k of RECORDS) {
            const right = Math.max(textWidth(s.ttl.replace('{s}', String(RECORD[k].ttl)), fs - 2), textWidth(s.expired, fs - 2));
            if (textWidth(RECORD[k].text, fs - 2) + right + 10 > inner(v.cache)) problems.push(`${tag} ${k} kaydı sığmaz`);
          }
        }
        if (textWidth(s.cache, fs) > inner(v.cache)) problems.push(`${tag} ${s.cache} sığmaz`);
        if (rowY(v, v.cache, RECORDS.length) + 4 > v.cache[3]) problems.push(`${tag} önbellek taşar`);
        // Sonuç: dört satır.
        for (const t of [s.result]) if (textWidth(t, fs) > inner(v.result)) problems.push(`${tag} ${t} sığmaz`);
        for (const t of [s.waiting, ANSWER_IP, 'NXDOMAIN', s.messages.replace('{m}', '8'), s.time.replace('{ms}', '90'), s.outside.replace('{d}', '3'), s.noOutside])
          if (textWidth(t, fs - 1) > inner(v.result)) problems.push(`${tag} ${t} sığmaz`);
        if (rowY(v, v.result, 4) + 4 > v.result[3]) problems.push(`${tag} sonuç taşar`);
        const footW = Math.max(...Object.values(s.foot).map((x) => textWidth(x, fs - 1)));
        if ((v.width < 500 ? 8 : 14) + footW > v.width - 4) problems.push(`${tag} alt satır sığmaz`);
      }
    expect(problems).toEqual([]);
    expect(DNSCOZUM_NARROW.height).toBeLessThanOrEqual(290);
  });
});
