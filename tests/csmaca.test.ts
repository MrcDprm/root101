import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import { csmacaLabTexts } from '../src/i18n/csmaca-deney.ts';
import {
  CA_LESSON,
  counterAt,
  cwOf,
  DIFS,
  DURATION,
  experiment,
  FRAME_BYTES,
  frameOf,
  hears,
  lesson,
  LESSON_STEPS,
  momentsOf,
  PICKS,
  RETRY_LIMIT,
  SIFS,
  simulate,
  SLOT,
  stateAt,
  STATIONS,
  TIME,
  timeoutOf,
  type CaParams,
  type CaRun,
  type NodeId,
  type Station,
  type Tx,
} from '../src/lib/csmaca.ts';

const STYLE = /[()"“”«»âÂ]/;
const NAMES = { a: 'A', b: 'B', c: 'C', ap: 'AP' };
const line = (x: Tx) => `${x.kind} ${x.from}>${x.to} ${x.start}-${x.end}${x.ok ? '' : ' x'}`;

// Deneyin bütün ayarları: RTS/CTS açık ya da kapalı, C yakın ya da gizli, her istasyona dört seçim, kayıp ACK yok ya da
// üç istasyondan birinin.
const ALL: CaParams[] = [];
for (const rts of [true, false])
  for (const near of [true, false])
    for (const a of PICKS)
      for (const b of PICKS)
        for (const c of PICKS) for (const lostAck of [null, ...STATIONS] as (Station | null)[]) ALL.push({ rts, near, picks: { a, b, c }, lostAck });
const RUNS: readonly CaRun[] = ALL.map(simulate);

const own = (r: CaRun) => r.txs.filter((x) => x.from !== 'ap');
const fresh = (r: CaRun) => own(r).filter((x) => x.kind === 'rts' || !r.params.rts);
// s istasyonunun t anında duyduğu, başka birinin gönderimi.
const heardAt = (r: CaRun, s: NodeId, t: number) => r.txs.some((x) => x.from !== s && hears(r.params, s, x.from) && x.start <= t && t < x.end);
const navAt = (r: CaRun, s: Station, t: number) => r.navs.some((n) => n.station === s && n.start <= t && t < n.end);

describe('802.11 süreleri', () => {
  it('OFDM yayın süreleri, DIFS ve Duration alanları birbirini tutar', () => {
    expect(TIME).toEqual({ rts: 52, cts: 44, ack: 44, data: 248 });
    expect(DIFS).toBe(34);
    expect(DURATION).toEqual({ rts: 384, cts: 324, data: 60, ack: 0 });
    // RTS'in süresi alışverişin sonuna kadar gider: CTS, DATA ve ACK aralarındaki SIFS'lerle.
    expect(TIME.rts + DURATION.rts).toBe(TIME.rts + 3 * SIFS + TIME.cts + TIME.data + TIME.ack);
    expect(cwOf(1)).toBe(15);
    expect(cwOf(2)).toBe(31);
    expect(cwOf(3)).toBe(63);
    expect(cwOf(9)).toBe(1023);
  });

  it('çerçevelerin baytları FCS ile birlikte süre hesabındaki boylarla aynı; Duration küçük uçtan yazılır', () => {
    const run = simulate({ ...CA_LESSON, lostAck: 'a' });
    for (const kind of ['rts', 'cts', 'ack', 'data'] as const) {
      const tx = run.txs.find((x) => x.kind === kind) as Tx;
      expect(encodeFrame(frameOf(tx)).bytes.length + 4).toBe(FRAME_BYTES[kind]);
    }
    const rts = encodeFrame(frameOf(run.txs[0] as Tx)).bytes;
    // b4 00 Frame Control, 0x0180 = 384 küçük uçtan 80 01.
    expect(rts.slice(0, 4)).toEqual([0xb4, 0x00, 0x80, 0x01]);
    const retry = run.txs.find((x) => x.kind === 'data' && x.station === 'a' && x.attempt > 1) as Tx;
    const view = frameView(frameOf(retry), 'en');
    expect(view.layers.map((l) => l.title)).toEqual([
      'IEEE 802.11 Data, Flags: ....R..T',
      'Logical-Link Control',
      'Internet Protocol Version 4, Src: 192.168.1.11, Dst: 192.168.1.1',
      'Internet Control Message Protocol',
      'Data (1472 bytes)',
    ]);
    const lines = view.layers[0]?.fields.map((f) => f.line) ?? [];
    expect(lines).toContain('Duration: 60 microseconds');
    expect(lines).toContain('Frame Control Field: Data, To DS, Retry (0x0809)');
    expect(lines).toContain('Sequence number: 1204');
    expect(frameView(frameOf(run.txs[1] as Tx), 'en').layers[0]?.fields.map((f) => f.line)).toEqual([
      'Frame Control Field: Clear-to-send (0xc400)',
      'Duration: 324 microseconds',
      'Receiver address: 3c:22:fb:41:0a:11',
    ]);
  });
});

describe('CSMA/CA dersi', () => {
  const { run, moments, timeline } = lesson();

  it('A önce gönderir, sonra C, en son B; her alışveriş RTS, CTS, DATA ve ACK ile', () => {
    expect(run.txs.map(line)).toEqual([
      'rts a>ap 52-104',
      'cts ap>a 120-164',
      'data a>ap 180-428',
      'ack ap>a 444-488',
      'rts c>ap 549-601',
      'cts ap>c 617-661',
      'data c>ap 677-925',
      'ack ap>c 941-985',
      'rts b>ap 1028-1080',
      'cts ap>b 1096-1140',
      'data b>ap 1156-1404',
      'ack ap>b 1420-1464',
    ]);
    expect(timeline.steps.map((s) => s.id)).toEqual([...LESSON_STEPS]);
    expect(moments.map((m) => m.now)).toEqual([0, 52, 164, 488, 549, 661, 985, 1028, 1140, 1464]);
  });

  it("gizli C, A'nın RTS'i sırasında saymayı sürdürür, CTS'i duyunca donar; B RTS'i duyunca donar", () => {
    expect(run.freezes).toEqual([
      { station: 'b', t: 52, left: 4 },
      { station: 'c', t: 120, left: 3 },
      { station: 'b', t: 549, left: 1 },
    ]);
    // 100. mikrosaniyede A'nın RTS'i havada; C onu duymaz ve sayar, B donmuş bekler.
    expect(stateAt(run, 'c', 100).state).toBe('backoff');
    expect(counterAt(run, 'c', 100).value).toBe(5);
    expect(stateAt(run, 'b', 100).state).toBe('frozen');
    expect(stateAt(run, 'c', 140).state).toBe('frozen');
    expect(stateAt(run, 'c', 300).state).toBe('nav');
    expect(stateAt(run, 'a', 300).state).toBe('send');
    expect(stateAt(run, 'a', 500).state).toBe('done');
    // B'nin NAV'ı RTS'ten, C'ninki CTS'ten; ikisi de ACK'in bittiği anda biter.
    expect(run.navs.slice(0, 2)).toEqual([
      { station: 'b', start: 104, end: 488, by: 0 },
      { station: 'c', start: 164, end: 488, by: 1 },
    ]);
  });

  it('RTS/CTS kapalıyken aynı ayarda A ile C AP\'de çarpışır', () => {
    const off = simulate({ ...CA_LESSON, rts: false });
    const [a, c] = off.txs;
    expect([a, c].map((x) => x && line(x))).toEqual(['data a>ap 52-300 x', 'data c>ap 142-390 x']);
    expect(STATIONS.every((s) => off.outcomes[s].delivered !== null)).toBe(true);
    expect(off.end).toBeGreaterThan(run.end);
  });
});

describe('CSMA/CA benzetimi, bütün ayarlar', () => {
  it('her çerçeve yeniden deneme sınırından önce teslim edilir; AP her istasyonun verisini bir kez üst katmana verir', () => {
    const problems: string[] = [];
    RUNS.forEach((r, i) => {
      for (const s of STATIONS) {
        const o = r.outcomes[s];
        if (o.delivered === null || o.attempts >= RETRY_LIMIT) problems.push(`${JSON.stringify(ALL[i])} ${s}`);
        const got = r.txs.filter((x) => x.kind === 'data' && x.station === s && x.ok);
        if (got.filter((x) => !x.duplicate).length !== 1) problems.push(`${JSON.stringify(ALL[i])} ${s} kopya`);
      }
    });
    expect(problems).toEqual([]);
  });

  it('istasyon kanalı duyduğu ya da NAV sürdüğü sürece göndermez; göndermeden önce DIFS boyunca kanal boştur', () => {
    const problems: string[] = [];
    RUNS.forEach((r, i) => {
      for (const x of fresh(r)) {
        const s = x.station;
        // Aynı slotta başlayan başka bir gönderen duyulamaz; çarpışma o yüzden olur.
        const busy = r.txs.some((y) => y !== x && y.from !== s && hears(r.params, s, y.from) && y.start < x.start && x.start < y.end);
        if (busy || navAt(r, s, x.start)) problems.push(`${i} ${line(x)} dolu kanal`);
        for (let t = x.start - DIFS; t < x.start; t++) if (heardAt(r, s, t) || navAt(r, s, t)) problems.push(`${i} ${line(x)} DIFS ${t}`);
      }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('her denemede sayılan slot sayısı seçilen sayıya eşit; seçim CW içinde ve CW her başarısızlıkta iki katına çıkar', () => {
    const problems: string[] = [];
    RUNS.forEach((r, i) => {
      for (const c of r.choices) {
        if (c.pick > c.cw || c.cw !== cwOf(c.attempt)) problems.push(`${i} ${c.station} cw`);
        const tx = fresh(r).find((x) => x.station === c.station && x.attempt === c.attempt) as Tx;
        const counted = r.slots.filter((x) => x.station === c.station && x.start >= c.t && x.end <= tx.start).length;
        if (counted !== c.pick) problems.push(`${i} ${c.station}#${c.attempt} ${counted}/${c.pick}`);
      }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("AP yalnızca bozulmadan aldığı çerçeveye SIFS sonra cevap verir; CTS'ten SIFS sonra DATA gelir", () => {
    const problems: string[] = [];
    RUNS.forEach((r, i) => {
      for (const y of r.txs.filter((x) => x.from === 'ap')) {
        const asked = r.txs.find((x) => x.from === y.station && x.end + SIFS === y.start);
        const want = y.kind === 'cts' ? 'rts' : 'data';
        if (!asked || asked.kind !== want || !asked.ok) problems.push(`${i} ${line(y)}`);
      }
      for (const x of own(r)) {
        if (x.ok !== (r.txs.some((y) => y.from === 'ap' && y.station === x.station && y.start === x.end + SIFS))) problems.push(`${i} ${line(x)} yanıt`);
        if (x.kind === 'data' && r.params.rts) {
          const cts = r.txs.find((y) => y.kind === 'cts' && y.station === x.station && y.end + SIFS === x.start);
          if (!cts?.ok) problems.push(`${i} ${line(x)} CTS yok`);
        }
      }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("AP'de üst üste binen çerçevelerin hiçbiri çözülmez; birbirini duyan istasyonlar yalnızca aynı anda başlarsa çarpışır", () => {
    const problems: string[] = [];
    RUNS.forEach((r, i) => {
      const mine = own(r);
      for (const x of mine)
        for (const y of mine) {
          if (x === y || !(x.start < y.end && y.start < x.end)) continue;
          if (x.ok || y.ok) problems.push(`${i} ${line(x)} ${line(y)} çözüldü`);
          if (hears(r.params, x.station, y.station) && x.start !== y.start) problems.push(`${i} ${line(x)} ${line(y)} duyarken`);
        }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("RTS/CTS açıkken çarpışan DATA çok daha azdır; gizli istasyon yokken DATA hiç çarpışmaz", () => {
    const dataClashes = (rts: boolean, near: boolean) =>
      RUNS.filter((r) => r.params.rts === rts && r.params.near === near).reduce((n, r) => n + r.txs.filter((x) => x.kind === 'data' && x.clash.length > 0).length, 0);
    expect(dataClashes(true, true)).toBe(0);
    expect(dataClashes(true, false)).toBeLessThan(dataClashes(false, false) / 4);
  });

  it("NAV'ı yalnızca çerçeveyi bozulmadan duyan istasyon kurar ve NAV alışverişin sonunda biter", () => {
    const problems: string[] = [];
    RUNS.forEach((r, i) => {
      for (const n of r.navs) {
        const by = r.txs[n.by] as Tx;
        if (!hears(r.params, n.station, by.from) || n.start !== by.end || n.end !== by.end + by.duration) problems.push(`${i} ${n.station} ${line(by)}`);
      }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('adımlarda saat geri gitmez ve her parça bir adımda görünür', () => {
    const problems: string[] = [];
    RUNS.forEach((r, i) => {
      const ms = momentsOf(r);
      ms.forEach((m, j) => {
        if (j > 0 && (m.now < (ms[j - 1]?.now ?? 0) || m.from !== ms[j - 1]?.now)) problems.push(`${i} adım ${j}`);
      });
      const seen = ms.flatMap((m) => (m.kind === 'group' ? m.parts.map((x) => x.tx) : []));
      if (seen.length !== own(r).length) problems.push(`${i} parçalar`);
      if (ms.at(-1)?.now !== r.end) problems.push(`${i} son ${ms.at(-1)?.now} ${r.end}`);
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('çerçeve yanıt beklenen sürede gelmezse zaman aşımı yanıtın biteceği andır', () => {
    expect(timeoutOf('rts')).toBe(SIFS + TIME.cts);
    expect(timeoutOf('data')).toBe(SIFS + TIME.ack);
    expect(SLOT).toBe(9);
  });
});

describe('CSMA/CA deneyinin metinleri', () => {
  it('iki dilde aynı anahtarlar', () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(csmacaLabTexts.en.steps)).toEqual(keys(csmacaLabTexts.tr.steps));
    expect(keys(csmacaLabTexts.en.controls)).toEqual(keys(csmacaLabTexts.tr.controls));
    expect(keys(csmacaLabTexts.en.scene)).toEqual(keys(csmacaLabTexts.tr.scene));
  });

  it('ayarların bir kısmında her adımın metni iki dilde eksiksiz doluyor', () => {
    const problems: string[] = [];
    ALL.filter((_, i) => i % 7 === 0).forEach((p) => {
      const e = experiment(p);
      for (const lang of ['tr', 'en'] as const) {
        const t = csmacaLabTexts[lang];
        for (const text of e.texts)
          for (const part of [text.title, ...text.body]) {
            const out = renderPart(part, t.steps, NAMES, t.and);
            if (/\{\w+\}|@/.test(out) || STYLE.test(out) || out === part.key) problems.push(`${lang} ${part.key}: ${out}`);
          }
      }
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('saymayı sürdürür denen istasyon o an gerçekten DIFS bekler ya da sayar; NAV, donma ve yanıt beklemede söylenmez', () => {
    const problems: string[] = [];
    ALL.forEach((p, i) => {
      const e = experiment(p);
      e.texts.forEach((t, j) => {
        const m = e.moments[j];
        if (!m || m.kind !== 'group') return;
        for (const b of t.body) {
          if (b.key !== 'duymaz') continue;
          // Cümle, adını taşıdığı göndericinin çerçevesi başladığı ana aittir.
          const sender = String(b.vars?.sta).slice(1);
          const start = m.parts.find((x) => x.station === sender && x.fresh)?.start ?? -1;
          for (const x of String(b.vars?.stas).split('|').map((y) => y.slice(1) as Station)) {
            const state = stateAt(e.run, x, start).state;
            if (state !== 'difs' && state !== 'backoff') problems.push(`${i} adım ${j} ${x} ${state}`);
          }
        }
      });
    });
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('ilk adım ayarları söyler; çarpışma adımı gizli istasyonu, son adım toplam süreyi söyler', () => {
    const e = experiment({ ...CA_LESSON, rts: false });
    const keys = e.texts.map((t) => [t.title.key, ...t.body.map((b) => b.key)]);
    expect(keys[0]).toEqual(['b-basla', 'basla', 'ayar-rts-yok', 'ayar-gizli', 'ayar-secim']);
    expect(keys[2]).toContain('gizli-carpisma');
    expect(keys[2]?.[0]).toBe('b-carpisma');
    expect(keys.at(-1)).toContain('son-rts-yok');
    const near = experiment({ ...CA_LESSON, rts: false, near: true }).texts.at(-1);
    expect(near?.body.map((b) => b.key)).toContain('son');
    const lost = experiment({ ...CA_LESSON, lostAck: 'a' });
    const flat = lost.texts.flatMap((t) => [t.title.key, ...t.body.map((b) => b.key)]);
    expect(flat).toContain('ack-kayip');
    expect(flat).toContain('kopya');
    expect(flat).toContain('veri-tekrar');
  });
});
