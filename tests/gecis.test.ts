import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView, onesComplementSum, type FrameSpec } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import { gecisLabTexts } from '../src/i18n/gecis-deney.ts';
import {
  ALL_PARAMS,
  attemptsOf,
  build,
  carries,
  curlLines,
  experiment,
  GECIS_LESSON,
  hopPosition,
  lesson,
  LESSON_STEPS,
  GECIS_NARROW,
  GECIS_WIDE,
  headingWidth,
  LINK_MTU,
  STRIP_X,
  stripLayout,
  type StripBox,
  LINKS,
  linkEnds,
  NODES,
  plan as planOf,
  segmentsOf,
  SERVER4,
  SERVER6,
  speaks4,
  speaks6,
  statusAt,
  SYNTH6,
  tunnelLines,
  tunnelOf,
  TUNNEL_MTU,
  type GecisParams,
  type GecisRun,
  type Hop,
} from '../src/lib/gecis.ts';
import { fill } from '../src/i18n/ui.ts';

const STYLE = /[()"“”«»âÂ]/;
const lines = (f: FrameSpec) => frameView(f, 'tr').layers.flatMap((l) => [l.title, ...l.fields.map((x) => x.line)]);
const frameOf = (run: GecisRun, hop: Hop, leg: number) => run.frames[hop.legs[leg]?.frame ?? ''] as FrameSpec;
const hopsOf = (run: GecisRun) => run.waves.flatMap((w) => w.hops);
const ip6 = (f: FrameSpec) => f.find((l) => l.layer === 'ipv6')?.values;
const ip4 = (f: FrameSpec) => f.find((l) => l.layer === 'ipv4')?.values;

describe('IPv6 geçişi çerçeveleri', () => {
  const run = build(GECIS_LESSON);
  const syn = hopsOf(run).filter((h) => h.kind === 'syn');

  it('tünelde IPv6 paketi protokol numarası 41 olan IPv4 başlığının içinde gider', () => {
    const f = frameOf(run, syn[1] as Hop, 0);
    expect(f.map((l) => l.layer)).toEqual(['eth', 'ipv4', 'ipv6', 'tcp-mss']);
    const shown = lines(f);
    expect(shown).toContain('Type: IPv4 (0x0800)');
    expect(shown).toContain('Protocol: IPv6 (41)');
    expect(shown).toContain('Internet Protocol Version 4, Src: 192.0.2.1, Dst: 192.0.2.10');
    expect(shown).toContain(`Internet Protocol Version 6, Src: 2001:db8:a::10, Dst: ${SERVER6}`);
    // Dış başlık 20, iç başlık 40, MSS seçenekli TCP 24 bayt.
    const bytes = encodeFrame(f).bytes;
    expect(bytes.length - 14).toBe(84);
    expect((bytes[16] as number) * 256 + (bytes[17] as number)).toBe(84);
    expect(bytes[14 + 9]).toBe(41);
  });

  it('düz IPv6 bağlantısında Ethernet türü 0x86dd, SYN MSS 1440 ister', () => {
    const f = frameOf(run, syn[0] as Hop, 0);
    expect(f.map((l) => l.layer)).toEqual(['eth', 'ipv6', 'tcp-mss']);
    expect(lines(f)).toContain('Type: IPv6 (0x86dd)');
    expect(f[2]?.values.opt).toBe(0x020405a0);
  });

  it('tünel iç paketin Hop Limit değerini bir kez azaltır; dış TTL tünel içindeki her router ile azalır', () => {
    const hl = syn.flatMap((h) => h.legs.map((l) => ip6(run.frames[l.frame] as FrameSpec)?.hlim));
    expect(hl).toEqual([64, 63, 63, 63, 62]);
    const outer = (syn[1] as Hop).legs.map((l) => ip4(run.frames[l.frame] as FrameSpec)?.ttl);
    expect(outer).toEqual([64, 63, 62]);
    // Ters yönde tünelin girişi R4, çıkışı R1.
    const back = hopsOf(run).find((h) => h.kind === 'synack') as Hop;
    expect(ip4(frameOf(run, back, 1))).toMatchObject({ src: '192.0.2.10', dst: '192.0.2.1', ttl: 64 });
    expect(back.legs.map((l) => l.carry)).toEqual(['v6', '6in4', '6in4', '6in4', 'v6']);
  });

  it('DNS cevabı AAAA kaydını 16 baytlık adresle taşır', () => {
    const answer = hopsOf(run).find((h) => h.kind === 'dns-a' && h.label === 'AAAA') as Hop;
    const shown = lines(frameOf(run, answer, 0));
    expect(shown).toContain(`example.com: type AAAA, class IN, ttl 300, addr ${SERVER6}`);
    const bytes = encodeFrame(frameOf(run, answer, 0)).bytes;
    // Cevabın sonu: veri uzunluğu 16 ve adresin baytları.
    expect(bytes.slice(-18, -16)).toEqual([0, 16]);
    expect(bytes.slice(-16, -14)).toEqual([0x20, 0x01]);
  });

  it('DNS64 adresi IPv4 adresini 64:ff9b::/96 önekinin son 32 bitine yazar', () => {
    const [a, b, c, d] = SERVER4.split('.').map(Number) as [number, number, number, number];
    expect(SYNTH6).toBe(`64:ff9b::${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`);
    const r = build({ ...GECIS_LESSON, client: 'v6', server: 'none' });
    const answer = hopsOf(r).find((h) => h.kind === 'dns-a') as Hop;
    expect(lines(frameOf(r, answer, 0))).toContain(`example.com: type AAAA, class IN, ttl 300, addr ${SYNTH6}`);
  });

  it('NAT64 adresleri ve portu çevirir, Hop Limit değerini TTL değerine taşır', () => {
    const r = build({ ...GECIS_LESSON, client: 'v6', server: 'none' });
    const s = hopsOf(r).filter((h) => h.kind === 'syn');
    expect(s.map((h) => h.legs.map((l) => l.carry).join())).toEqual(['v6', 'v4,v4,v4,v4']);
    expect(ip6(frameOf(r, s[0] as Hop, 0))).toMatchObject({ dst: SYNTH6, hlim: 64 });
    expect(ip4(frameOf(r, s[1] as Hop, 0))).toMatchObject({ src: '192.0.2.1', dst: SERVER4, ttl: 63, proto: 6 });
    expect(frameOf(r, s[1] as Hop, 0).at(-1)?.values.sport).toBe(40001);
    const back = hopsOf(r).find((h) => h.kind === 'synack') as Hop;
    expect(ip6(frameOf(r, back, back.legs.length - 1))).toMatchObject({ src: SYNTH6, dst: '2001:db8:a::10' });
    expect(frameOf(r, back, back.legs.length - 1).at(-1)?.values.dport).toBe(50412);
  });

  it('Packet Too Big 1280 bayt, MTU 1480 söyler ve sağlama toplamı doğru', () => {
    const r = build({ ...GECIS_LESSON, big: true });
    const ptb = hopsOf(r).find((h) => h.kind === 'ptb') as Hop;
    const f = frameOf(r, ptb, 0);
    const bytes = encodeFrame(f).bytes;
    expect(bytes.length - 14).toBe(1280);
    expect(lines(f)).toContain('Type: Packet Too Big (2)');
    expect(lines(f)).toContain('MTU: 1480');
    // Sözde başlıkla birlikte toplam, sağlama toplamı dahil, 0xffff çıkar.
    const msg = bytes.slice(14 + 40);
    const pseudo = [...bytes.slice(14 + 8, 14 + 40), 0, 0, msg.length >> 8, msg.length & 255, 0, 0, 0, 58];
    expect(onesComplementSum([...pseudo, ...msg])).toBe(0xffff);
    // Alıntı, atılan paketin başıdır: IPv6 sürüm alanıyla başlar.
    expect(msg[8]).toBe(0x60);
  });
});

describe('IPv6 geçişi dersi', () => {
  const { plan, timeline } = lesson();

  it('altı dalga: iki DNS, üç SYN parçası ve SYN,ACK; adım sayısı derse uyar', () => {
    expect(timeline.steps.map((s) => s.id)).toEqual([...LESSON_STEPS]);
    expect(plan.run.waves.map((w) => w.kind)).toEqual(['dns-q', 'dns-a', 'segment', 'segment', 'segment', 'synack']);
    expect(plan.run.tunnel).toEqual({ entry: 'r1', exit: 'r4' });
    expect(plan.run.connected?.family).toBe('v6');
  });

  it('saat ilerledikçe curl satırları gelir ve bağlantı kurulur', () => {
    expect(curlLines(plan.run, 0)).toEqual([]);
    expect(curlLines(plan.run, 2).slice(1)).toEqual(['* Host example.com:443 was resolved.', `* IPv6: ${SERVER6}`, `* IPv4: ${SERVER4}`]);
    expect(curlLines(plan.run, 3).at(-1)).toBe(`*   Trying [${SERVER6}]:443...`);
    expect(statusAt(plan.run, 5.5)).toBe('waiting');
    expect(statusAt(plan.run, 6)).toBe('connected');
    expect(curlLines(plan.run, 6).at(-1)).toBe(`* Connected to example.com (${SERVER6}) port 443`);
  });

  it('tünel uçları kendi ayarını gösterir, aradaki router göstermez', () => {
    expect(tunnelLines(plan.run, 'r1')).toContain('sit1: ipv6/ip remote 192.0.2.10 local 192.0.2.1 ttl 64');
    expect(tunnelLines(plan.run, 'r4')).toContain('sit1: ipv6/ip remote 192.0.2.1 local 192.0.2.10 ttl 64');
    expect(tunnelLines(plan.run, 'r2')).toBeNull();
  });

  it('paket her bağlantıya eşit süre ayırır; kaybolan paket son bağlantının ortasında kalır', () => {
    const hop = plan.hops.find((h) => h.kind === 'syn' && h.legs.length === 3) as Hop;
    expect(hopPosition(hop, 0)).toEqual({ leg: 0, t: 0.1 });
    expect(hopPosition(hop, 0.5).leg).toBe(1);
    expect(hopPosition(hop, 1)).toEqual({ leg: 2, t: 0.9 });
    expect(hopPosition({ ...hop, end: 'lost' }, 1)).toEqual({ leg: 2, t: 0.5 });
  });
});

describe('IPv6 geçişi deneyinin bütün ayarları', () => {
  it('108 ayar; her bağlantının kabını iki ucu da biliyor ve hiçbir paket MTU değerini aşmıyor', () => {
    expect(ALL_PARAMS.length).toBe(108);
    const problems: string[] = [];
    for (const p of ALL_PARAMS) {
      const run = build(p);
      for (const h of hopsOf(run))
        for (const l of h.legs) {
          const ok = l.carry === 'v6' ? speaks6(p, l.from) && speaks6(p, l.to) : speaks4(p, l.from) && speaks4(p, l.to);
          if (!ok) problems.push(`${JSON.stringify(p)} ${l.link} ${l.carry}`);
          if (l.size > LINK_MTU) problems.push(`${JSON.stringify(p)} ${l.link} ${l.size} bayt`);
          encodeFrame(run.frames[l.frame] as FrameSpec);
        }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  // Sahne bağlantı çizgisini bu sonuca göre çizer: iki ucun ortak bildiği sürümler.
  it('bağlantı yalnız iki ucunun da bildiği sürümü taşır', () => {
    expect(carries(GECIS_LESSON, 'r1-r2')).toEqual({ v6: false, v4: true });
    expect(carries(GECIS_LESSON, 'istemci-r1')).toEqual({ v6: true, v4: true });
    expect(carries({ ...GECIS_LESSON, core: { r2: 'v6', r3: 'v4' } }, 'r2-r3')).toEqual({ v6: false, v4: false });
    expect(carries({ ...GECIS_LESSON, core: { r2: 'v6', r3: 'dual' } }, 'r2-r3')).toEqual({ v6: true, v4: false });
    expect(carries({ ...GECIS_LESSON, client: 'v6' }, 'istemci-r1')).toEqual({ v6: true, v4: false });
  });

  it('tünel yalnız IPv6 bilmeyen bir router varken kurulur ve iki ucu dual stack', () => {
    for (const p of ALL_PARAMS) {
      const t = tunnelOf(p);
      const needs = p.core.r2 === 'v4' || p.core.r3 === 'v4';
      if (!needs) expect(t).toBeNull();
      if (t) {
        expect(speaks4(p, t.entry) && speaks6(p, t.entry)).toBe(true);
        expect(speaks4(p, t.exit) && speaks6(p, t.exit)).toBe(true);
      }
    }
  });

  it('bağlantı, en az bir denemenin yolu açıksa kurulur; deneme sırası Happy Eyeballs kuralına uyar', () => {
    const problems: string[] = [];
    for (const p of ALL_PARAMS) {
      const run = build(p);
      const fams = run.attempts.map((a) => a.family).join();
      const want = p.client === 'v6' ? (p.server === 'none' ? 'nat64' : 'v6') : p.server === 'none' ? 'v4' : run.attempts[0]?.outcome === 'ok' ? 'v6' : 'v6,v4';
      if (fams !== want) problems.push(`${JSON.stringify(p)} denemeler ${fams}`);
      if (!!run.connected !== run.attempts.some((a) => a.outcome === 'ok')) problems.push(`${JSON.stringify(p)} bağlantı`);
      // Sunucunun IPv6'sı bozuksa IPv6 denemesi ya kaybolur ya da daha önce atılır.
      if (p.server === 'broken' && run.attempts[0]?.outcome === 'ok') problems.push(`${JSON.stringify(p)} bozuk IPv6 bağlandı`);
      // Ortak sürümü olmayan iki router arasından hiçbir şey geçmez.
      const r23 = carries(p, 'r2-r3');
      if (!r23.v4 && !r23.v6 && run.connected) problems.push(`${JSON.stringify(p)} kopuk yoldan bağlandı`);
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('büyük paket yalnız tünelden geçen IPv6 bağlantısında atılır; Packet Too Big sonrası 1480 baytla varır', () => {
    const problems: string[] = [];
    for (const p of ALL_PARAMS.filter((x) => x.big)) {
      const run = build(p);
      const kinds = run.waves.map((w) => w.kind);
      const viaTunnel = run.connected?.legs.some((l) => l.carry === '6in4') ?? false;
      const want = !run.connected ? [] : viaTunnel ? ['big', 'ptb', 'resend'] : ['big'];
      if (kinds.filter((k) => k === 'big' || k === 'ptb' || k === 'resend').join() !== want.join()) problems.push(`${JSON.stringify(p)} ${kinds.join()}`);
      if (viaTunnel) {
        const resend = run.waves.at(-1)?.hops[0] as Hop;
        if (resend.legs.some((l) => l.carry === '6in4' && l.size !== LINK_MTU)) problems.push(`${JSON.stringify(p)} tünelde 1500 değil`);
        if (resend.legs[0]?.size !== TUNNEL_MTU) problems.push(`${JSON.stringify(p)} yeniden gönderim ${resend.legs[0]?.size}`);
        if (!run.oversize || encodeFrame(run.frames[run.oversize] as FrameSpec).bytes.length - 14 !== LINK_MTU + 20) problems.push(`${JSON.stringify(p)} sığmayan paket`);
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('parçalar kap değişiminde bölünür; her SYN dalgası bir öncekinin bittiği düğümden başlar', () => {
    for (const p of ALL_PARAMS) {
      const run = build(p);
      run.attempts.forEach((a, k) => {
        const segs = run.waves.filter((w) => w.kind === 'segment' && w.attempt === k).map((w) => (w.hops[0] as Hop).legs);
        expect(segs.length).toBe(segmentsOf(a.legs).length);
        segs.forEach((s, i) => {
          if (i > 0) expect(s[0]?.from).toBe(segs[i - 1]?.at(-1)?.to);
          expect(new Set(s.map((l) => l.carry)).size).toBe(1);
        });
        expect(segs[0]?.[0]?.from).toBe('istemci');
      });
    }
  });
});

describe('IPv6 geçişi deneyinin metinleri', () => {
  const names = (lang: 'tr' | 'en') => gecisLabTexts[lang].names as Record<string, string>;

  it('iki dilde aynı anahtarlar; her cihazın adı var', () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(gecisLabTexts.en.steps)).toEqual(keys(gecisLabTexts.tr.steps));
    expect(keys(gecisLabTexts.en.controls)).toEqual(keys(gecisLabTexts.tr.controls));
    expect(keys(gecisLabTexts.en.scene)).toEqual(keys(gecisLabTexts.tr.scene));
    for (const lang of ['tr', 'en'] as const) {
      expect(keys(gecisLabTexts[lang].names)).toEqual([...NODES].sort());
      expect(keys(gecisLabTexts[lang].scene.names)).toEqual([...NODES].sort());
    }
  });

  it('her ayarda her adımın metni iki dilde eksiksiz doluyor ve yazım kurallarına uyuyor', () => {
    const problems: string[] = [];
    for (const p of ALL_PARAMS) {
      const e = experiment(p);
      if (e.texts.length !== e.timeline.steps.length) problems.push(`${JSON.stringify(p)} adım sayısı`);
      for (const lang of ['tr', 'en'] as const) {
        const t = gecisLabTexts[lang];
        for (const text of e.texts)
          for (const part of [text.title, ...text.body]) {
            const out = renderPart(part, t.steps, names(lang), t.and);
            if (/\{\w+\}|@/.test(out) || STYLE.test(out) || out === part.key) problems.push(`${lang} ${part.key}: ${out}`);
          }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  const keysOf = (p: GecisParams) => experiment(p).texts.flatMap((t) => [t.title.key, ...t.body.map((b) => b.key)]);

  it('bozuk IPv6 Happy Eyeballs ile IPv4 bağlantısına düşer', () => {
    const k = keysOf({ ...GECIS_LESSON, server: 'broken' });
    expect(k).toEqual(expect.arrayContaining(['b-kayip', 'kayip', 'b-he', 'syn-he', 'bagli-v4', 'he-sonuc']));
    const run = build({ ...GECIS_LESSON, server: 'broken' });
    expect(curlLines(run, run.waves.length).filter((l) => l.includes('Trying'))).toEqual([`*   Trying [${SERVER6}]:443...`, `*   Trying ${SERVER4}:443...`]);
  });

  it('yalnız IPv6 istemci DNS64 ve NAT64 ile IPv4 sunucuya bağlanır; bozuk IPv6da bağlanamaz', () => {
    expect(keysOf({ ...GECIS_LESSON, client: 'v6', server: 'none' })).toEqual(expect.arrayContaining(['dns-cevap-dns64', 'syn-nat64', 'nat64-ceviri', 'varir-nat64', 'synack-nat64', 'bagli-nat64']));
    expect(keysOf({ ...GECIS_LESSON, client: 'v6', server: 'none' })).not.toContain('varir-v4');
    const broken = keysOf({ ...GECIS_LESSON, client: 'v6', server: 'broken' });
    expect(broken).toEqual(expect.arrayContaining(['dns-cevap-aaaa', 'kayip', 'dns64-gercek', 'baglanamadi-v6']));
    const run = build({ ...GECIS_LESSON, client: 'v6', server: 'broken' });
    expect(statusAt(run, run.waves.length)).toBe('failed');
  });

  it('router ayarına göre paket tünele girer, düz gider ya da atılır', () => {
    expect(keysOf({ ...GECIS_LESSON, core: { r2: 'dual', r3: 'dual' } })).not.toContain('tunel-giris');
    expect(keysOf({ ...GECIS_LESSON, core: { r2: 'dual', r3: 'v4' } })).toContain('tunel-giris');
    expect(build({ ...GECIS_LESSON, core: { r2: 'dual', r3: 'v4' } }).tunnel).toEqual({ entry: 'r2', exit: 'r4' });
    expect(keysOf({ ...GECIS_LESSON, core: { r2: 'v4', r3: 'v6' } })).toEqual(expect.arrayContaining(['dur-v6-tunel', 'dur-v4', 'baglanamadi']));
    expect(keysOf({ ...GECIS_LESSON, core: { r2: 'v6', r3: 'v4' } })).toEqual(expect.arrayContaining(['dur-v6-tek', 'dur-v4']));
    // IPv4 denemesi ilk parçasında atılınca adımın başlığı denemeyi değil atılmayı söyler.
    const dropped = experiment({ ...GECIS_LESSON, core: { r2: 'v6', r3: 'v4' } }).texts.at(-1);
    expect(dropped?.title.key).toBe('b-atildi');
    expect(dropped?.body.map((b) => b.key)).toContain('syn-he');
    // Yalnız IPv6 omurgada IPv4 sunucuya NAT64 de ulaşamaz.
    expect(keysOf({ ...GECIS_LESSON, client: 'v6', server: 'none', core: { r2: 'v6', r3: 'v6' } })).toEqual(expect.arrayContaining(['dur-v4', 'baglanamadi-v6']));
  });

  it('büyük paket metinleri tünelde atılır, Packet Too Big ve yeniden gönderim der', () => {
    expect(keysOf({ ...GECIS_LESSON, big: true })).toEqual(expect.arrayContaining(['buyuk-sigmaz', 'b-ptb', 'ptb', 'yeniden']));
    expect(keysOf({ ...GECIS_LESSON, big: true, core: { r2: 'dual', r3: 'dual' } })).toContain('buyuk-sigar-v6');
    expect(keysOf({ ...GECIS_LESSON, big: true, client: 'v6', server: 'none' })).toContain('buyuk-sigar-nat64');
    // IPv4 bağlantısında tünelden yalnız ağda tünel varsa söz edilir.
    expect(keysOf({ ...GECIS_LESSON, big: true, server: 'broken' })).toEqual(expect.arrayContaining(['buyuk-sigar-v4', 'buyuk-sigar-v4-tunel']));
    const noTunnel = keysOf({ ...GECIS_LESSON, big: true, server: 'broken', core: { r2: 'dual', r3: 'dual' } });
    expect(noTunnel).toContain('buyuk-sigar-v4');
    expect(noTunnel).not.toContain('buyuk-sigar-v4-tunel');
    const run = build({ ...GECIS_LESSON, big: true });
    expect(curlLines(run, run.waves.length).at(-1)).toContain('mtu 1480');
  });

  // Şerit sahnenin altında tek satırdır; en geniş hali Packet Too Big alıntısı ve tünele sığmayan 1520 baytlık paket.
  it('şeridin kutuları ve başlığı her ayarda, iki dilde ve iki ekran boyunda sahneye sığar', () => {
    const problems: string[] = [];
    const runs = ALL_PARAMS.map((p) => build(p));
    for (const lang of ['tr', 'en'] as const) {
      const labels = gecisLabTexts[lang].scene;
      for (const v of [GECIS_WIDE, GECIS_NARROW]) {
        const right = v.width - STRIP_X;
        if (headingWidth(labels.stripEmpty, v.font - 1) > right - STRIP_X) problems.push(`${lang} ${v.width} boş şerit`);
        for (const run of runs)
          for (const [ref, f] of Object.entries(run.frames)) {
            const { total, boxes } = stripLayout(f, labels, v.font - 2);
            const last = boxes.at(-1) as StripBox;
            if (last.x + last.w > right) problems.push(`${lang} ${v.width} ${ref} kutular ${Math.round(last.x + last.w)}`);
            const heading = fill(ref === run.oversize ? labels.stripOver : labels.strip, { n: total, mtu: LINK_MTU });
            if (headingWidth(heading, v.font - 1) > right - STRIP_X) problems.push(`${lang} ${v.width} ${ref} başlık`);
          }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it('her bağlantının iki ucu cihaz listesinde', () => {
    for (const l of LINKS) for (const n of linkEnds(l)) expect(NODES).toContain(n);
    expect(planOf(build(GECIS_LESSON)).hops.length).toBe(8);
    expect(attemptsOf(GECIS_LESSON).length).toBe(1);
  });
});
