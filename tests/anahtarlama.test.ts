import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { localNumbers, renderText } from '../src/lib/deney.ts';
import { anahtarlamaLabTexts } from '../src/i18n/anahtarlama-deney.ts';
import { ANAHTARLAMA_PARTS } from '../src/components/sahneler/AnahtarlamaSahnesi.tsx';
import {
  ACTIVITY,
  ANAHTARLAMA_NARROW,
  ANAHTARLAMA_WIDE,
  BAR_TAIL,
  barLabelWidth,
  binomial,
  boxWidth,
  CHANNELS,
  circuitTime,
  endOf,
  experiment,
  frameAt,
  laptopScale,
  LESSON_STAGES,
  lesson,
  LINKS,
  MODES,
  OTHER_LANES,
  OUR_LANE,
  overflowOf,
  packetAt,
  packetSlot,
  packetSpan,
  packetTime,
  PACKETS,
  percentText,
  receivedAt,
  SETUP_S,
  setupAt,
  textWidth,
  timeOf,
  TINY,
  USERS,
  type Params,
} from '../src/lib/anahtarlama.ts';

const STYLE = /[()"“”«»âÂ]/;
const LANGS = ['tr', 'en'] as const;
// Deneyin bütün ayarları.
const PARAMS: Params[] = PACKETS.flatMap((packets) => USERS.flatMap((users) => ACTIVITY.map((active) => ({ packets, users, active }))));

describe('İki yolun süresi', () => {
  it('dersin sayıları: devre 10,5 s, dört pakette 1,5 s, bölünmeden 3 s', () => {
    expect(circuitTime()).toBe(10.5);
    expect(packetSlot(4)).toBe(0.25);
    expect(packetTime(4)).toBe(1.5);
    expect(packetTime(1)).toBe(3);
    expect(packetTime(2)).toBe(2);
    expect(packetTime(8)).toBe(1.25);
  });

  it('depola ve ilet: bir hatta aynı anda tek paket, paket hat atlamadan ilerler, sonuncusu toplam sürede varır', () => {
    for (const P of PACKETS) {
      for (let i = 0; i < P; i++) {
        for (let j = 0; j < LINKS; j++) {
          const [a, b] = packetSpan(P, i, j);
          expect(b - a).toBeCloseTo(packetSlot(P));
          // Paket bir hattı bitirmeden sonrakine geçmez.
          if (j > 0) expect(a).toBeCloseTo(packetSpan(P, i, j - 1)[1]);
          // Önündeki paket bu hattı bırakmadan bu paket hatta girmez.
          if (i > 0) expect(a).toBeGreaterThanOrEqual(packetSpan(P, i - 1, j)[1] - 1e-9);
        }
      }
      expect(packetSpan(P, P - 1, LINKS - 1)[1]).toBeCloseTo(packetTime(P));
      const steps = 400;
      const last: number[] = Array.from({ length: P }, () => -1);
      for (let s = 0; s <= steps; s++) {
        const t = (s / steps) * packetTime(P);
        const onLink = new Map<number, number>();
        for (let i = 0; i < P; i++) {
          const at = packetAt(P, i, t);
          const pos = at.where === 'bekliyor' ? -1 : at.where === 'vardi' ? LINKS : at.link + at.q;
          expect(pos).toBeGreaterThanOrEqual(last[i]!);
          last[i] = pos;
          if (at.where === 'hat') onLink.set(at.link, (onLink.get(at.link) ?? 0) + 1);
        }
        for (const n of onLink.values()) expect(n).toBe(1);
      }
      expect(receivedAt('paket', { packets: P, users: 35, active: 10 }, packetTime(P))).toBe(1);
      expect(receivedAt('paket', { packets: P, users: 35, active: 10 }, packetTime(P) - 1e-6)).toBeCloseTo((P - 1) / P);
    }
  });

  it('devre: kurulumda sinyal önce gider ve hatları sırayla ayırır, sonra onay döner; veri kurulumdan sonra akar', () => {
    let reserved = 0;
    for (let s = 0; s <= 100; s++) {
      const st = setupAt((s / 100) * SETUP_S);
      expect(st.reserved).toBeGreaterThanOrEqual(reserved);
      reserved = st.reserved;
      expect(st.x).toBeGreaterThanOrEqual(0);
      expect(st.x).toBeLessThanOrEqual(LINKS);
    }
    expect(setupAt(0).forward).toBe(true);
    expect(setupAt(0).reserved).toBe(1);
    expect(setupAt(SETUP_S).forward).toBe(false);
    expect(setupAt(SETUP_S).reserved).toBe(LINKS);
    expect(setupAt(SETUP_S).x).toBeCloseTo(0);
    const p = { packets: 4, users: 35, active: 10 } as const;
    expect(receivedAt('devre', p, SETUP_S)).toBe(0);
    expect(receivedAt('devre', p, (SETUP_S + circuitTime()) / 2)).toBeCloseTo(0.5);
    expect(receivedAt('devre', p, circuitTime())).toBe(1);
  });

  it('kanallar: bizim kanalımız her hatta boş bir kanaldır; hatlarda boş kanal da vardır', () => {
    expect(OUR_LANE).toHaveLength(LINKS);
    expect(OTHER_LANES).toHaveLength(LINKS);
    OTHER_LANES.forEach((lanes, j) => {
      expect(lanes).toHaveLength(CHANNELS);
      expect(lanes[OUR_LANE[j]!]).toBe('bos');
      expect(lanes.filter((l) => l === 'bos').length).toBeGreaterThan(1);
      expect(lanes).toContain('susuyor');
    });
  });
});

describe('İstatistiksel çoğullama', () => {
  it('Kurose ve Ross örneği: 35 kullanıcı, yüzde 10 etkin; 10 kullanıcıdan fazlası yaklaşık 0,0004', () => {
    expect(overflowOf(35, 10)).toBeCloseTo(0.000424, 5);
    expect(percentText(overflowOf(35, 10))).toBe('0.042');
    for (const u of USERS) for (const a of ACTIVITY) expect(binomial(u, a / 100).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 10);
    for (const a of ACTIVITY) expect(overflowOf(10, a)).toBe(0);
    // Kullanıcı ya da etkinlik arttıkça hattın yetmeme olasılığı artar.
    for (const a of ACTIVITY) for (let i = 1; i < USERS.length; i++) expect(overflowOf(USERS[i]!, a)).toBeGreaterThan(overflowOf(USERS[i - 1]!, a));
    for (const u of USERS.slice(1)) for (let i = 1; i < ACTIVITY.length; i++) expect(overflowOf(u, ACTIVITY[i]!)).toBeGreaterThan(overflowOf(u, ACTIVITY[i - 1]!));
    expect(overflowOf(20, 10)).toBeLessThan(TINY);
    expect(percentText(0.0747)).toBe('7.5');
    expect(percentText(0.9211)).toBe('92');
  });
});

describe('Anahtarlama zaman çizelgesi', () => {
  it('adım sonunda gönderim bitmiş; saat adım içinde yalnız ileri akar; derste devre adımı kurulumun sonundan başlar', () => {
    for (const stages of [LESSON_STAGES, ...PARAMS.map((p) => experiment(p).stages)]) {
      stages.forEach((s, k) => {
        const end = frameAt(stages, k);
        expect(end.stage).toBe(s);
        if (s.show === 'run' || s.show === 'kur') expect(end.t).toBeCloseTo(endOf(s));
        if (s.show === 'run') expect(receivedAt(s.mode, s.p, end.t)).toBe(1);
        if (k === 0) return;
        let last = -1;
        for (let i = 1; i <= 20; i++) {
          const f = frameAt(stages, k - 1 + i / 20);
          expect(f.step).toBe(k);
          expect(f.t).toBeGreaterThanOrEqual(last);
          last = f.t;
        }
      });
    }
    const devre = LESSON_STAGES.findIndex((s) => s.id === 'devre');
    expect(frameAt(LESSON_STAGES, devre - 1 + 0.1).t).toBe(SETUP_S);
    expect(experiment(PARAMS[0]!).stages[0]!.from).toBe(0);
    expect(frameAt(LESSON_STAGES, 0).t).toBe(0);
  });
});

describe('Paket ve devre anahtarlama dersi', () => {
  const read = (lang: string) => readFileSync(fileURLToPath(new URL(`../icerik/ag/01-temeller/paket-devre-anahtarlama/${lang}.mdx`, import.meta.url)), 'utf-8').replace(/\r\n/g, '\n');
  const tr = read('tr');
  const en = read('en');

  it('mdx her adımı ve her parçayı anlatır', () => {
    expect(lesson().timeline.steps.map((s) => s.id)).toEqual(LESSON_STAGES.map((s) => s.id));
    for (const text of [tr, en]) {
      const steps = text.slice(text.indexOf('\nadimlar:'));
      const parts = text.slice(text.indexOf('\ncihazlar:'), text.indexOf('\nadimlar:'));
      for (const s of LESSON_STAGES) expect(steps).toContain(`\n  ${s.id}:\n`);
      for (const p of ANAHTARLAMA_PARTS) expect(parts).toContain(`\n  ${p}:\n`);
      expect(STYLE.test(text)).toBe(false);
    }
  });

  it('el yazısı metinler benzetimin sonucunu söyler', () => {
    for (const [text, d] of [
      [tr, ','],
      [en, '.'],
    ] as const) {
      for (const s of ['10,5 s', '1,5 s', '0,25 s', '250 kbit', '100 kbit/s', '3 s']) expect(text).toContain(s.replace(',', d));
    }
    expect(tr).toContain('%0,04');
    expect(en).toContain('0.04%');
    // Çözümlü soru: 640000 bit, 1,536 Mbit/s hat, 24 kanal, 500 ms kurulum.
    const channel = 1536000 / 24;
    expect(channel).toBe(64000);
    expect(640000 / channel + 0.5).toBe(10.5);
    expect(Math.round((640000 / 1536000) * 100) / 100).toBe(0.42);
    // Kendini sına: 5 paket, 4 hat; 2 Mbit/s 32 kanal.
    expect((4 + 5 - 1) * (1 / 5)).toBeCloseTo(1.6);
    expect(2000 / 32).toBe(62.5);
    for (const [text, d] of [
      [tr, ','],
      [en, '.'],
    ] as const)
      for (const s of ['64 kbit/s', '0,42 s', '1,6 s', '62,5 kbit/s']) expect(text).toContain(s.replace(',', d));
  });
});

describe('Paket ve devre anahtarlama deneyinin metinleri', () => {
  const keysOf = (o: object) => Object.keys(o).sort();

  it('iki dilde aynı anahtarlar', () => {
    const { tr: a, en: b } = anahtarlamaLabTexts;
    expect(keysOf(b.steps)).toEqual(keysOf(a.steps));
    expect(keysOf(b.scene)).toEqual(keysOf(a.scene));
    expect(keysOf(b.controls)).toEqual(keysOf(a.controls));
    for (const k of ['timeCols', 'userCols'] as const) expect(keysOf(b.controls[k])).toEqual(keysOf(a.controls[k]));
    expect(keysOf(b.scene.modes)).toEqual(keysOf(a.scene.modes));
    expect(keysOf(b.scene.nodes)).toEqual(keysOf(a.scene.nodes));
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor, yazım kurallarına uyuyor ve her anahtar kullanılıyor', () => {
    const used = new Set<string>();
    const problems: string[] = [];
    for (const p of PARAMS) {
      const lab = experiment(p);
      expect(lab.texts).toHaveLength(lab.timeline.steps.length);
      for (const x of lab.texts) for (const part of [x.title, ...x.body]) used.add(part.key);
      for (const lang of LANGS)
        for (const x of lab.texts) {
          const s = anahtarlamaLabTexts[lang];
          const r = renderText(x, s.steps, {}, s.and);
          for (const out of [r.baslik, localNumbers(r.metin, lang)]) if (!out || /\{\w+\}|@/.test(out) || STYLE.test(out)) problems.push(`${lang} ${JSON.stringify(p)}: ${out}`);
        }
    }
    expect(problems).toEqual([]);
    expect(Object.keys(anahtarlamaLabTexts.tr.steps).filter((k) => !used.has(k))).toEqual([]);
  });

  it('metin benzetimin sonucunu söyler', () => {
    for (const p of PARAMS) {
      const [devre, paket, dagilim] = experiment(p).texts.map((x) => renderText(x, anahtarlamaLabTexts.tr.steps, {}, 've').metin);
      expect(devre).toContain('10.5 s');
      expect(paket).toContain(`${packetTime(p.packets)} s`);
      const o = overflowOf(p.users, p.active);
      if (p.users <= CHANNELS) expect(dagilim).toContain('herkese bir kanal');
      else if (o < TINY) expect(dagilim).toContain('milyonda birden az');
      else expect(dagilim).toContain(`%${percentText(o)}`);
    }
  });

  it('kontrol ve sahne yazıları yazım kurallarına uyuyor', () => {
    for (const lang of LANGS) {
      const { controls: c, scene: s, hint } = anahtarlamaLabTexts[lang];
      const all = [
        hint,
        c.packets,
        c.users,
        c.active,
        c.activeUnit,
        c.now,
        c.times,
        c.usersTable,
        c.tiny,
        c.none,
        ...Object.values(c.timeCols),
        ...Object.values(c.userCols),
        ...Object.values(s.nodes),
        ...Object.values(s.modes),
        s.link,
        s.channels,
        s.message,
        s.received,
        s.setup,
        s.ack,
        s.clock,
        s.done,
        s.axisK,
        s.axisP,
        s.limit,
        s.over,
        s.overTiny,
        s.overNone,
      ];
      expect(all.filter((x) => STYLE.test(x))).toEqual([]);
    }
  });
});

describe('Paket ve devre anahtarlama sahnesi', () => {
  it('yol, kutular, grafik ve çubuklar sahneye sığar; yazılar yerlerine sığar; telefonda sahne kısa kalır', () => {
    const problems: string[] = [];
    for (const v of [ANAHTARLAMA_WIDE, ANAHTARLAMA_NARROW]) {
      const paper = v.bars[1] - 8;
      const band = v.lane * CHANNELS;
      const nodeTop = v.y - band / 2 - 22 - v.font;
      // Düğüm adları kip başlığının altında kalır.
      if (nodeTop < 22 + 4) problems.push(`${v.width} düğüm adı başlığa değiyor`);
      const k = laptopScale(v);
      if (v.xs[0] - 17 * k < 0 || v.xs[3] + 17 * k > v.width) problems.push(`${v.width} dizüstü dışarıda`);
      for (let j = 0; j < LINKS; j++) {
        const len = v.xs[j + 1]! - v.xs[j]! - 2 * v.node - 8;
        // Bir hatta aynı anda tek paket olur; paket hattın en çok üçte biri kadardır ki kaydığı görülsün.
        if (len < 3 * 20) problems.push(`${v.width} hat ${j} kısa`);
      }
      // Kanal yazısı kutuların üstünde biter, kutular kağıdın içinde kalır.
      if (v.y + band / 2 + 32 > v.boxY - 8 - v.font) problems.push(`${v.width} kanal yazısı kutuya değiyor`);
      if (v.boxY + 14 > paper) problems.push(`${v.width} kutular`);
      const bw = boxWidth(v);
      if (v.xs[0] - bw / 2 < 0 || v.xs[3] + bw / 2 > v.width) problems.push(`${v.width} kutu dışarıda`);
      const [cx, cy, cw, ch] = v.chart;
      if (cx + cw > v.width || cy + ch + 28 > paper || cy - 8 - v.font < 0) problems.push(`${v.width} grafik`);
      if (v.bars[0] + v.bars[2] > v.width || v.bars[1] + v.bars[3] > v.height) problems.push(`${v.width} çubuklar`);
      for (const lang of LANGS) {
        const s = anahtarlamaLabTexts[lang].scene;
        for (const m of MODES) if (textWidth(s.modes[m], v.font) + 12 > barLabelWidth(v)) problems.push(`${lang} ${v.width} ${s.modes[m]}`);
        if (textWidth(`${circuitTime()} s`, v.font - 1) + 8 > BAR_TAIL) problems.push(`${lang} ${v.width} süre`);
        // Kanal yazısı iki yönlendiricinin dış kenarları arasına sığar.
        if (textWidth(s.channels, v.font - 2) > v.xs[2] - v.xs[1] + 2 * v.node + 40) problems.push(`${lang} ${v.width} kanal yazısı`);
        if (textWidth(s.message, v.font - 2) > v.xs[1] - v.node - 4) problems.push(`${lang} ${v.width} mesaj`);
        if (textWidth(s.received, v.font - 2) > v.width - v.xs[2] - v.node - 4) problems.push(`${lang} ${v.width} alınan`);
        if (textWidth(s.axisK, v.font - 2) > cw) problems.push(`${lang} ${v.width} eksen`);
        for (const key of ['over', 'overTiny', 'overNone'] as const) {
          const text = s[key].replace('{channels}', String(CHANNELS)).replace('{p}', '0.042');
          // Kanal sınırının sağında kalan yere sığar.
          if (textWidth(text, v.font - 1) + 10 > cw * (1 - (CHANNELS + 1) / 51)) problems.push(`${lang} ${v.width} ${key}`);
        }
      }
    }
    expect(problems).toEqual([]);
    expect(ANAHTARLAMA_NARROW.height).toBeLessThanOrEqual(290);
    expect(timeOf('devre', PARAMS[0]!)).toBe(circuitTime());
  });
});
