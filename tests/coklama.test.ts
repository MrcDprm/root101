import { describe, expect, it } from 'vitest';
import { frameView, type FrameSpec } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import { coklamaLabTexts } from '../src/i18n/coklama-deney.ts';
import {
  ALL_PARAMS,
  ANSWER,
  build,
  CLIENT_IP,
  clientLines,
  clientStatus,
  CLIENTS,
  COKLAMA_DEFAULT,
  COKLAMA_NARROW,
  COKLAMA_WIDE,
  eventsOf,
  experiment,
  hopPath,
  hopsAt,
  isOpen,
  lesson,
  LESSON_STEPS,
  lastRequest,
  lookupAt,
  ARRIVE_LAYER,
  PACKET_H,
  packetWidth,
  PILL_GAP,
  pillLeft,
  pillWidth,
  pointAlong,
  sameParams,
  SERVER_IP,
  SERVICE,
  SERVICES,
  sockPoint,
  socketsAt,
  ssLines,
  type CoklamaParams,
  type CoklamaRun,
  type Hop,
} from '../src/lib/coklama.ts';

const STYLE = /[()"“”«»âÂ]/;
const lines = (f: FrameSpec) => frameView(f, 'tr').layers.flatMap((l) => [l.title, ...l.fields.map((x) => x.line)]);
const frameOf = (run: CoklamaRun, hop: Hop) => run.frames[hop.frame] as FrameSpec;
const hopsOf = (run: CoklamaRun) => run.waves.flatMap((w) => w.hops);
const ip4 = (f: FrameSpec) => f.find((l) => l.layer === 'ipv4')?.values;
const tcpOf = (f: FrameSpec) => f.find((l) => l.layer === 'tcp' || l.layer === 'tcp-mss')?.values as Record<string, number>;
const run = (p: Partial<CoklamaParams>) => build({ ...COKLAMA_DEFAULT, ...p }, eventsOf({ ...COKLAMA_DEFAULT, ...p }));

describe('Port çoğullama çerçeveleri', () => {
  const { run: ders } = lesson();
  const hops = hopsOf(ders);

  it('kapalı TCP portu SYN segmentine RST,ACK ile cevap verir; ACK numarası SYN sırasının bir fazlası', () => {
    const syn = hops.find((h) => h.kind === 'syn' && h.drop) as Hop;
    const rst = hops.find((h) => h.kind === 'rst') as Hop;
    const s = tcpOf(frameOf(ders, syn));
    const r = tcpOf(frameOf(ders, rst));
    expect(r.flags).toBe(0x014);
    expect(r.seq).toBe(0);
    expect(r.ack).toBe((s.seq as number) + 1);
    expect([r.sport, r.dport]).toEqual([s.dport, s.sport]);
    expect(lines(frameOf(ders, rst)).join('\n')).toContain('RST');
    // Linux RST'yi DF bitiyle ve IP kimliği 0 ile gönderir.
    expect(ip4(frameOf(ders, rst))).toMatchObject({ id: 0, flagsfrag: 0x4000 });
  });

  it('kapalı UDP portu ICMP tür 3 kod 3 gönderir ve atılan sorgunun IP ve UDP başlığını alıntılar', () => {
    const query = hops.find((h) => h.kind === 'sorgu' && h.drop) as Hop;
    const icmp = hops.find((h) => h.kind === 'icmp') as Hop;
    const f = frameOf(ders, icmp);
    expect(f.map((l) => l.layer)).toEqual(['eth', 'ipv4', 'icmp', 'ipv4', 'udp', 'dns', 'dns-rr']);
    expect(f[2]?.values).toMatchObject({ type: 3, code: 3 });
    expect(f[1]?.values).toMatchObject({ proto: 1, src: SERVER_IP, dst: CLIENT_IP.a });
    expect(f.slice(3)).toEqual(frameOf(ders, query).slice(1));
    expect(lines(f)).toEqual(expect.arrayContaining(['Type: Destination unreachable (3)', 'Code: 3']));
    // ICMP hata mesajı DF bitsiz gider, TOS alanı 0xc0.
    expect(f[1]?.values).toMatchObject({ tos: 0xc0, flagsfrag: 0 });
  });

  it('DNS cevabı sorunun portlarını ters çevirir ve example.com adresini taşır', () => {
    const [q, a] = ders.waves[0]?.hops as Hop[];
    const qu = frameOf(ders, q as Hop).find((l) => l.layer === 'udp')?.values;
    const au = frameOf(ders, a as Hop).find((l) => l.layer === 'udp')?.values;
    expect(au).toEqual({ sport: qu?.dport, dport: qu?.sport });
    expect(lines(frameOf(ders, a as Hop)).join('\n')).toContain(ANSWER);
  });

  it('açık TCP portunda üçlü el sıkışma: SYN, SYN,ACK, ACK; veri segmenti aynı portlarla gider', () => {
    const w = ders.waves[1];
    expect(w?.hops.map((h) => [h.kind, h.dir])).toEqual([
      ['syn', 'in'],
      ['synack', 'out'],
      ['ack', 'in'],
    ]);
    const [syn, synack, ack] = (w?.hops as Hop[]).map((h) => tcpOf(frameOf(ders, h)));
    expect(synack?.flags).toBe(0x012);
    expect(synack?.ack).toBe((syn?.seq as number) + 1);
    expect(ack).toMatchObject({ flags: 0x010, seq: (syn?.seq as number) + 1, ack: (synack?.seq as number) + 1, sport: syn?.sport, dport: 443 });
    expect(ip4(frameOf(ders, w?.hops[1] as Hop))).toMatchObject({ id: 0, flagsfrag: 0x4000 });
    const data = hops.find((h) => h.kind === 'veri') as Hop;
    expect(tcpOf(frameOf(ders, data))).toMatchObject({ sport: ders.waves[1]?.sport, dport: 443 });
  });
});

describe('Port çoğullama dersi', () => {
  const { run: ders, timeline } = lesson();

  it('altı dalga ve yedi adım', () => {
    expect(ders.waves.length).toBe(6);
    expect(timeline.steps.map((s) => s.id)).toEqual([...LESSON_STEPS]);
  });

  it('A ve B aynı kaynak portu kullansa da 443 portunda iki ayrı ESTAB soketi açılır', () => {
    const a = ders.waves[1];
    const b = ders.waves[2];
    expect(a?.sport).toBe(b?.sport);
    const estab = socketsAt(ders, 99).filter((s) => s.state === 'ESTAB');
    expect(estab.map((s) => s.peer)).toEqual([
      { client: 'a', port: a?.sport },
      { client: 'b', port: b?.sport },
    ]);
    expect(new Set(estab.map((s) => s.id)).size).toBe(2);
  });

  it('veri segmenti dinleyen sokete değil kendi bağlantısının soketine gider', () => {
    const w = ders.waves[3];
    expect(w?.hops[0]?.sock).toBe(ders.waves[1]?.sock);
    expect(w?.hops[0]?.sock).not.toBe('dinle-nginx');
  });

  it('SYN varınca sürece bağlı olmayan SYN-RECV kaydı açılır, ACK varınca ESTAB olur; ss ikisini de gösterir', () => {
    const states = (now: number) => socketsAt(ders, now).filter((s) => s.peer).map((s) => s.state);
    expect(states(1.3)).toEqual([]);
    expect(states(1.4)).toEqual(['SYN-RECV']);
    expect(states(1.95)).toEqual(['SYN-RECV']);
    expect(states(2)).toEqual(['ESTAB']);
    const half = socketsAt(ders, 1.5).find((s) => s.state === 'SYN-RECV');
    expect(half).toMatchObject({ pid: null, fd: null, peer: { client: 'a', port: 50412 } });
    const recv = ssLines(socketsAt(ders, 1.5)).find((l) => l.includes('SYN-RECV'));
    expect(recv).toContain('198.51.100.10:50412');
    expect(recv).not.toContain('users:');
    const ss = ssLines(socketsAt(ders, 99));
    expect(ss[0]).toBe('$ ss -tuanp');
    expect(ss.filter((l) => l.startsWith('tcp   ESTAB')).length).toBe(2);
    expect(ss.find((l) => l.startsWith('udp'))).toContain('0.0.0.0:53');
  });

  it('taşıma katmanının aradığı anahtar paket katmana varınca görünür; kapalı portta bulunamaz', () => {
    expect(lookupAt(ders, 0.2)).toBeNull();
    expect(lookupAt(ders, 0.5)).toMatchObject({ proto: 'udp', port: 53, found: true });
    expect(lookupAt(ders, 4.5)).toMatchObject({ proto: 'tcp', port: 8080, found: false });
    expect(lookupAt(ders, 3.8)).toMatchObject({ proto: 'tcp', port: 443, found: true });
    // ACK da taşıma katmanında dört alanla aranır ve SYN-RECV kaydını bulur.
    expect(lookupAt(ders, 2.95)).toMatchObject({ proto: 'tcp', client: 'b', sport: 50412, found: true });
  });

  it('istemcinin terminali sonuçları sırayla yazar', () => {
    expect(clientLines(ders, 0, 'a')).toEqual(['$ sysctl net.ipv4.ip_local_port_range', 'net.ipv4.ip_local_port_range = 32768 60999']);
    const all = clientLines(ders, 99, 'a');
    expect(all).toContain(ANSWER);
    expect(all).toContain(`nc: connect to ${SERVER_IP} port 8080 (tcp) failed: Connection refused`);
    expect(all.at(-1)).toBe(`;; communications error to ${SERVER_IP}#8080: connection refused`);
    expect(clientStatus(ders, 99, 'b')).toBe('ok');
    expect(clientStatus(ders, 99, 'a')).toBe('refused');
    expect(clientStatus(ders, 2.5, 'b')).toBeNull();
    // Sonuç, istemcinin bitmiş son isteğinindir: 443 bağlantısından sonra A bağlı, UDP 8080'den sonra reddedilmiş.
    expect(lastRequest(ders, 2, 'a')?.event).toMatchObject({ proto: 'tcp', port: 443 });
    expect(lastRequest(ders, 6, 'a')?.event).toMatchObject({ proto: 'udp', port: 8080 });
  });
});

describe('Port çoğullama deneyinin bütün ayarları', () => {
  it('256 ayar; her ayarın deneyi kuruluyor, ayarlar birbirinden farklı', () => {
    expect(ALL_PARAMS.length).toBe(256);
    for (const p of ALL_PARAMS) expect(ALL_PARAMS.filter((q) => sameParams(p, q)).length).toBe(1);
  });

  it('bir port ancak onu dinleyen servis çalışıyorsa açıktır; kapalı porta giden paket sokete varmaz', () => {
    for (const p of ALL_PARAMS) {
      const r = build(p, eventsOf(p));
      for (const w of r.waves) {
        if (w.result === 'local') continue;
        const open = isOpen(p, w.event.proto, w.event.port);
        expect(w.result === 'ok').toBe(open);
        const inHop = w.hops[0] as Hop;
        expect(inHop.drop).toBe(!open);
        expect(inHop.sock === null).toBe(!open);
      }
    }
  });

  it('UDP ikinci sorguyu aynı sokete verir, TCP her bağlantıya yeni soket açar', () => {
    const udp = run({ proto: 'udp', port: 53 });
    expect(udp.waves.map((w) => w.sock)).toEqual(['dinle-unbound', 'dinle-unbound']);
    expect(socketsAt(udp, 99).length).toBe(3);
    const tcp = run({ port: 22, second: 'ayni' });
    expect(tcp.waves.slice(0, 2).map((w) => w.sport)).toEqual([50412, 50413]);
    expect(socketsAt(tcp, 99).filter((s) => s.service === 'sshd' && s.state === 'ESTAB').map((s) => s.pid)).toEqual([1905, 1906]);
  });

  it('tek portluk aralıkta yalnız TCP ikinci bağlantıyı açamaz; UDP portu cevaptan sonra yeniden kullanır', () => {
    const tcp = run({ second: 'ayni', range: 'tek' });
    expect(tcp.waves.map((w) => w.result)).toEqual(['ok', 'local', 'ok']);
    expect(tcp.waves[1]?.hops).toEqual([]);
    expect(clientLines(tcp, 99, 'a')).toContain(`nc: connect to ${SERVER_IP} port 443 (tcp) failed: Cannot assign requested address`);
    const udp = run({ proto: 'udp', port: 53, second: 'ayni', range: 'tek' });
    expect(udp.waves.map((w) => [w.result, w.sport])).toEqual([
      ['ok', 50412],
      ['ok', 50412],
    ]);
    // Aralık yalnız A için daralır; B yine 50412'yi alır.
    expect(run({ range: 'tek' }).waves.map((w) => w.result)).toEqual(['ok', 'ok', 'ok']);
    // Kapalı porta giden ilk denemenin portu tutulmaz; ikinci deneme de aynı portla RST alır.
    expect(run({ port: 8080, second: 'ayni', range: 'tek' }).waves.map((w) => [w.result, w.sport])).toEqual([
      ['refused', 50412],
      ['refused', 50412],
    ]);
  });

  it('durdurulan servis portunu kapatır; TCP RST, UDP ICMP alır', () => {
    expect(hopsOf(run({ stopped: ['nginx'] })).map((h) => h.kind)).toEqual(['syn', 'rst', 'syn', 'rst']);
    expect(hopsOf(run({ proto: 'udp', port: 53, stopped: ['unbound'] })).map((h) => h.kind)).toEqual(['sorgu', 'icmp', 'sorgu', 'icmp']);
    // unbound yalnız UDP 53'ü dinler; TCP 53 kapalıdır.
    expect(run({ port: 53 }).waves.map((w) => w.result)).toEqual(['refused', 'refused']);
    expect(eventsOf({ ...COKLAMA_DEFAULT, stopped: ['nginx'] }).some((e) => e.kind === 'veri')).toBe(false);
  });
});

describe('Port çoğullama deneyinin metinleri', () => {
  const names = (lang: 'tr' | 'en') => coklamaLabTexts[lang].names as Record<string, string>;
  const keysOf = (p: Partial<CoklamaParams>) => experiment({ ...COKLAMA_DEFAULT, ...p }).texts.flatMap((t) => [t.title.key, ...t.body.map((b) => b.key)]);

  it('iki dilde aynı anahtarlar; her istemcinin ve servisin adı var', () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(coklamaLabTexts.en.steps)).toEqual(keys(coklamaLabTexts.tr.steps));
    expect(keys(coklamaLabTexts.en.controls)).toEqual(keys(coklamaLabTexts.tr.controls));
    expect(keys(coklamaLabTexts.en.scene)).toEqual(keys(coklamaLabTexts.tr.scene));
    for (const lang of ['tr', 'en'] as const) expect(keys(coklamaLabTexts[lang].names)).toEqual([...CLIENTS, ...SERVICES].sort());
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor ve yazım kurallarına uyuyor', () => {
    const problems: string[] = [];
    const used = new Set<string>();
    for (const p of ALL_PARAMS) {
      const e = experiment(p);
      if (e.texts.length !== e.timeline.steps.length) problems.push(`${JSON.stringify(p)} adım sayısı`);
      for (const lang of ['tr', 'en'] as const) {
        const t = coklamaLabTexts[lang];
        for (const text of e.texts)
          for (const part of [text.title, ...text.body]) {
            used.add(part.key);
            const out = renderPart(part, t.steps, names(lang), t.and);
            if (/\{\w+\}|@/.test(out) || STYLE.test(out) || out === part.key) problems.push(`${lang} ${part.key}: ${out}`);
          }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
    const unused = Object.keys(coklamaLabTexts.tr.steps).filter((k) => !used.has(k));
    expect(unused).toEqual([]);
  });

  it('metinler olaya uyar: dört alan, aynı UDP soketi, kapalı port ve yerel hata', () => {
    expect(keysOf({})).toEqual(expect.arrayContaining(['tcp-dinle', 'tcp-yeni', 'tcp-fark-ip', 'veri-ayir']));
    expect(keysOf({ second: 'ayni' })).toEqual(expect.arrayContaining(['port-sec-yine', 'tcp-fark-port']));
    expect(keysOf({ port: 22 })).toContain('tcp-yeni-sshd');
    expect(keysOf({ proto: 'udp', port: 53 })).toEqual(expect.arrayContaining(['udp-ayir', 'udp-ayni-soket', 'udp-cevap', 'b-udp']));
    expect(keysOf({ stopped: ['nginx'] })).toEqual(expect.arrayContaining(['basla-durdu', 'kapali-durdu', 'kapali-tcp', 'b-rst']));
    expect(keysOf({ proto: 'udp', port: 8080 })).toEqual(expect.arrayContaining(['kapali-udp', 'b-icmp']));
    expect(keysOf({ proto: 'udp', port: 8080 })).not.toContain('kapali-durdu');
    expect(keysOf({ second: 'ayni', range: 'tek' })).toEqual(expect.arrayContaining(['basla-tek', 'b-yerel', 'yerel', 'veri-tek']));
    expect(keysOf({ stopped: [...SERVICES] })).toContain('basla-servis-yok');
  });
});

describe('Port çoğullama sahnesi', () => {
  it('soket kutuları ve paketler her ayarda iki ekran boyunda sunucunun içinde kalır', () => {
    const problems: string[] = [];
    for (const v of [COKLAMA_WIDE, COKLAMA_NARROW]) {
      const right = v.server.x + v.server.w;
      for (const p of ALL_PARAMS) {
        const r = build(p, eventsOf(p));
        const sockets = socketsAt(r, 99);
        for (const s of sockets) {
          const [x, y] = sockPoint(v, sockets, s.id) as readonly [number, number];
          if (x - v.sockBox[0] / 2 < v.server.x || x + v.sockBox[0] / 2 > right) problems.push(`${v.width} ${s.id} yatay`);
          // Soket kutusu taşıma katmanına değmez.
          if (y + v.sockBox[1] / 2 > v.transportY - v.layerH / 2 - 4) problems.push(`${v.width} ${s.id} dikey`);
        }
        for (let now = 0.05; now < r.waves.length; now += 0.1)
          for (const { hop, t } of hopsAt(r, now)) {
            const [x] = pointAlong(hopPath(v, hop, socketsAt(r, now)), t, hop.dir === 'in' ? 0.75 : undefined);
            const w = packetWidth(hop.label, v.font);
            if (x - w / 2 < 0 || x + w / 2 > v.width) problems.push(`${v.width} ${hop.label} sahne dışında`);
          }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('istemcinin sonuç etiketi sahnede kalır ve iki istemcinin paket yoluna değmez', () => {
    const problems: string[] = [];
    const labels = ALL_PARAMS.flatMap((p) => build(p, eventsOf(p)).waves.flatMap((w) => w.hops.map((h) => h.label)));
    for (const v of [COKLAMA_WIDE, COKLAMA_NARROW]) {
      const half = Math.max(...labels.map((l) => packetWidth(l, v.font))) / 2;
      if (half >= PILL_GAP) problems.push(`${v.width} paket ${half}`);
      for (const lang of ['tr', 'en'] as const) {
        const sc = coklamaLabTexts[lang].scene;
        for (const c of CLIENTS)
          for (const text of [sc.ok, sc.answered, sc.refused, sc.local]) {
            const w = pillWidth(text, v.font);
            const x = pillLeft(v, c, w);
            if (x < 4 || x + w > v.width - 4) problems.push(`${lang} ${v.width} ${c} ${text} sahne dışında`);
            for (const o of CLIENTS) {
              const ox = v.client[o][0];
              if (x < ox + half && x + w > ox - half) problems.push(`${lang} ${v.width} ${c} ${text} ${o} yolunda`);
            }
          }
        // İki istemcinin etiketi, en uzun metinlerle bile birbirine binmez.
        const texts = [sc.ok, sc.answered, sc.refused, sc.local];
        for (const ta of texts)
          for (const tb of texts) {
            const wa = pillWidth(ta, v.font);
            const xa = pillLeft(v, 'a', wa);
            const xb = pillLeft(v, 'b', pillWidth(tb, v.font));
            if (xa + wa > xb) problems.push(`${lang} ${v.width} ${ta} ile ${tb} üst üste`);
          }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('süreç kutusunda servisin adı ve süreç numarası yan yana sığar', () => {
    for (const v of [COKLAMA_WIDE, COKLAMA_NARROW])
      for (const s of SERVICES) {
        const mono = (text: string, font: number) => text.length * font * 0.62;
        expect(mono(s, v.font - 1) + mono(`pid ${SERVICE[s].pid}`, v.font - 2) + 8).toBeLessThan(v.processBox[0] - 16);
      }
  });

  it('sokete varan paket başka bir soketin kutusuna ve arama etiketine değmez', () => {
    const problems: string[] = [];
    for (const v of [COKLAMA_WIDE, COKLAMA_NARROW])
      for (const p of ALL_PARAMS) {
        const r = build(p, eventsOf(p));
        r.waves.forEach((w, i) =>
          w.hops.forEach((hop) => {
            if (hop.dir !== 'in' || !hop.sock) return;
            const sockets = socketsAt(r, i + hop.end - 0.001);
            const [x, y] = pointAlong(hopPath(v, hop, sockets), 1, ARRIVE_LAYER);
            const pw = packetWidth(hop.label, v.font);
            for (const s of sockets) {
              const [sx, sy] = sockPoint(v, sockets, s.id) as readonly [number, number];
              const overlapX = Math.abs(x - sx) < (pw + v.sockBox[0]) / 2;
              const overlapY = Math.abs(y - sy) < (PACKET_H + v.sockBox[1]) / 2;
              if (overlapX && overlapY) problems.push(`${v.width} ${JSON.stringify(p)} ${hop.label} ${s.id} üstünde`);
            }
            // Arama etiketi taşıma katmanının 24 birim üstüne kadar uzanır; paket ona değmez.
            if (y + PACKET_H / 2 > v.transportY - v.layerH / 2 - 24) problems.push(`${v.width} ${hop.label} etikete değiyor`);
          }),
        );
      }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('gelen paket taşıma katmanına yolun dörtte üçünde varır', () => {
    const { run: ders } = lesson();
    const hop = ders.waves[1]?.hops[0] as Hop;
    const path = hopPath(COKLAMA_WIDE, hop, socketsAt(ders, 1));
    expect(pointAlong(path, 0.75, 0.75)[1]).toBeCloseTo(COKLAMA_WIDE.transportY);
    expect(pointAlong(path, 0, 0.75)).toEqual(path[0]);
    expect(pointAlong(path, 1, 0.75)).toEqual(path.at(-1));
  });
});
