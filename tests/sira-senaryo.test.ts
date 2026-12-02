import { findOverlaps, resolveStates, type SceneState } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import tcpTopic from '../icerik/ag/06-tasima/tcp-baglanti/konu.ts';
import udpTopic from '../icerik/ag/06-tasima/udp/konu.ts';
import flowTopic from '../icerik/ag/06-tasima/akis-kontrolu/konu.ts';
import dhcpTopic from '../icerik/ag/05-ag/dhcp/konu.ts';
import natTopic from '../icerik/ag/05-ag/nat/konu.ts';
import traceTopic from '../icerik/ag/05-ag/icmp-traceroute/konu.ts';
import httpTopic from '../icerik/ag/07-uygulama/http/konu.ts';
import mailTopic from '../icerik/ag/07-uygulama/e-posta/konu.ts';
import socketTopic from '../icerik/ag/07-uygulama/soket/konu.ts';
import { encodeFrame } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import type { NetworkTopic, SequenceTopic } from '../src/lib/konu.ts';
import { runSeqLab, type SeqParams } from '../src/lib/sira-senaryo.ts';
import { sequenceLayout, sequenceOutOfBounds, sequenceShapes, sequenceView, validateSequence } from '../src/lib/sira.ts';
import { terminals } from '../src/lib/ag.ts';
import { seqLabTexts } from '../src/i18n/sira-deney.ts';

const seq = (t: NetworkTopic): SequenceTopic => {
  if (t.kind !== 'sira' || !t.lab) throw new Error('deneyli sıra konusu değil');
  return t;
};
const tcp = seq(tcpTopic);
const udp = seq(udpTopic);
const flow = seq(flowTopic);
const dhcp = seq(dhcpTopic);
const nat = seq(natTopic);
const trace = seq(traceTopic);
const http = seq(httpTopic);
const mail = seq(mailTopic);
const sock = seq(socketTopic);
const labelsOf = (s: SceneState) =>
  Object.values(s)
    .filter((e) => e.kind === 'message')
    .map((e) => String(e.label))
    .sort();
const STYLE = /[()"“”«»âÂ]/;

function run(topic: SequenceTopic, p: SeqParams) {
  const r = runSeqLab(topic.lab!, p, topic.sequence, 'd');
  const states = resolveStates(r.timeline as never);
  const last = states.at(-1) ?? {};
  const keys = r.texts.flatMap((t) => [t.title.key, ...t.body.map((b) => b.key)]);
  const term = (id: string) => terminals(last).find((x) => x.id === id)?.lines.join('\n') ?? '';
  return { r, states, last, keys, term };
}
const arrowKeys = (s: SceneState) =>
  Object.values(s)
    .filter((e) => e.kind === 'message')
    .map((e) => String(e.lab))
    .sort();

describe('TCP bağlantısı deneyi', () => {
  it('dersteki yedi segmenti aynı kimliklerle yeniden üretir', () => {
    expect(arrowKeys(run(tcp, tcp.lab!.lesson).last)).toEqual(arrowKeys(resolveStates(tcp.timeline).at(-1) ?? {}));
  });

  it('kapalı porta bağlanınca RST gelir, nc Connection refused yazar', () => {
    const { keys, term, last } = run(tcp, { server: 'closed', closer: 'client', lost: [] });
    expect(keys).toContain('al-rst');
    expect(term('terminal-nc')).toContain('Connection refused');
    expect(arrowKeys(last)).toEqual(['rst.1', 'syn.1']);
  });

  it('SYN üç kez kaybolursa istemci vazgeçer', () => {
    const { keys, term } = run(tcp, { server: 'listen', closer: 'client', lost: ['syn.1', 'syn.2', 'syn.3'] });
    expect(keys).toContain('syn-vazgec');
    expect(term('terminal-nc')).toContain('timed out');
  });

  it('SYN,ACK kaybolunca el sıkışma yeniden gönderimle tamamlanır', () => {
    const { last, keys } = run(tcp, { server: 'listen', closer: 'client', lost: ['synack.1'] });
    expect(arrowKeys(last)).toContain('synack.2');
    expect(keys).toContain('b-kapandi');
  });

  it('son ACK kaybolursa karşı taraf FIN segmentini yeniden gönderir, TIME-WAIT ACK ile cevaplar', () => {
    const { keys, last } = run(tcp, { server: 'listen', closer: 'server', lost: ['ackfin-b.1'] });
    expect(keys).toContain('al-fin-b-tekrar');
    expect(arrowKeys(last)).toContain('ackfin-b.2');
    expect(keys).toContain('b-kapandi');
  });
});

describe('UDP deneyi', () => {
  it('dersteki datagramları aynı kimliklerle yeniden üretir', () => {
    expect(arrowKeys(run(udp, udp.lab!.lesson).last)).toEqual(arrowKeys(resolveStates(udp.timeline).at(-1) ?? {}));
  });

  it('kapalı porta sorgu ICMP port unreachable getirir, dig yeniden denemez', () => {
    const { keys, term, last } = run(udp, { port: 'closed', queries: 1, lost: [] });
    expect(keys).toContain('kapali-port');
    expect(term('terminal-dig')).toContain('connection refused');
    expect(arrowKeys(last)).toEqual(['q0.1', 'r0.1']);
  });

  it('üç deneme de kaybolursa dig vazgeçer', () => {
    const { keys, term } = run(udp, { port: 'open', queries: 1, lost: ['q0.1', 'r0.2', 'q0.3'] });
    expect(keys).toContain('vazgec');
    expect(term('terminal-dig')).toContain('no servers could be reached');
  });
});

describe('akış kontrolü deneyi', () => {
  it('dersteki gibi tampon dolar, pencere sıfırlanır, yoklama ve güncellemeyle veri yine ulaşır', () => {
    const { keys, last } = run(flow, flow.lab!.lesson);
    for (const k of ['akis-sifir', 'akis-yoklama', 'akis-guncelleme', 'akis-son']) expect(keys).toContain(k);
    expect(arrowKeys(last).filter((k) => k !== 'undefined')).toEqual(expect.arrayContaining(['ack.1', 'probe.1', 'pack.1', 'upd.1']));
  });

  it('uygulama hemen okursa pencere hiç sıfırlanmaz', () => {
    const { keys } = run(flow, { buffer: 200, read: 'hizli', segments: 5, lost: [] });
    expect(keys).not.toContain('akis-sifir');
    expect(keys).toContain('akis-son');
  });

  it('pencere güncellemesi kaybolursa yoklama pencerenin açıldığını öğrenir', () => {
    const { keys } = run(flow, { buffer: 200, read: 'durdu', segments: 3, lost: ['upd.1'] });
    expect(keys).toContain('akis-yoklama-cevap');
    expect(keys).toContain('akis-son');
  });
});

describe('DHCP deneyi', () => {
  it('dersteki altı mesajı aynı kimliklerle yeniden üretir', () => {
    expect(arrowKeys(run(dhcp, dhcp.lab!.lesson).last)).toEqual(arrowKeys(resolveStates(dhcp.timeline).at(-1) ?? {}));
  });

  it('sunucu yoksa üç DISCOVER sonrası vazgeçilir', () => {
    const { keys, term, last } = run(dhcp, { server: 'closed', renew: 'ack', lost: [] });
    expect(keys).toContain('dhcp-vazgec');
    expect(term('terminal-dhclient')).toContain('No DHCPOFFERS received');
    expect(arrowKeys(last)).toEqual(['discover.1', 'discover.2', 'discover.3']);
  });

  it('yenilemede NAK gelirse istemci baştan başlayıp yeni adres alır', () => {
    const { keys, term } = run(dhcp, { server: 'open', renew: 'nak', lost: [] });
    expect(keys).toContain('dhcp-nak-al');
    expect(term('terminal-dhclient')).toContain('bound to 192.168.1.57');
  });

  it('OFFER kaybolursa istemci DISCOVER yayınını yeniden gönderir', () => {
    const { keys, last } = run(dhcp, { server: 'open', renew: 'ack', lost: ['offer.1'] });
    expect(keys).toContain('dhcp-discover-yeniden');
    expect(arrowKeys(last)).toContain('offer.2');
  });
});

describe('NAT deneyi', () => {
  it('dersteki mesajları aynı kimliklerle yeniden üretir', () => {
    expect(arrowKeys(run(nat, nat.lab!.lesson).last)).toEqual(arrowKeys(resolveStates(nat.timeline).at(-1) ?? {}));
  });

  it('port yönlendirmesi varsa dışarıdan gelen bağlantı içeri iletilir', () => {
    const { keys, last } = run(nat, { gelen: 'var', yonlendirme: 'var', lost: [] });
    expect(keys).toContain('nat-yonlendirme-ic');
    expect(Object.values(last).some((e) => e.kind === 'message' && e.to === 'istemci' && e.label === 'SYN :22')).toBe(true);
  });

  it('çevrilmiş SYN kaybolursa istemci yeniden dener, router aynı eşleşmeyi kullanır', () => {
    const { keys, last } = run(nat, { gelen: 'yok', yonlendirme: 'yok', lost: ['syn-dis.1'] });
    expect(keys).toContain('nat-ceviri-var');
    expect(arrowKeys(last)).toContain('syn-ic.2');
  });
});

describe('traceroute deneyi', () => {
  it('dersteki okları aynı kimliklerle yeniden üretir', () => {
    expect(arrowKeys(run(trace, trace.lab!.lesson).last)).toEqual(arrowKeys(resolveStates(trace.timeline).at(-1) ?? {}));
  });

  it('router sessiz kalırsa ilk satır yıldız olur, hedefe yine varılır', () => {
    const { term, keys } = run(trace, { router: 'sessiz', sunucu: 'port', lost: [] });
    expect(term('terminal-traceroute')).toContain(' 1  *');
    expect(term('terminal-traceroute')).toContain(' 2  203.0.113.80');
    expect(keys).toContain('trace-hedef');
  });

  it('sunucu güvenlik duvarıyla sessizse traceroute atlama sınırında durur', () => {
    const { term, keys } = run(trace, { router: 'cevap', sunucu: 'firewall', lost: [] });
    expect(term('terminal-traceroute')).toContain(' 4  *');
    expect(keys).toContain('trace-sinir');
  });
});

describe('HTTP deneyi', () => {
  const labels = (s: SceneState) =>
    Object.values(s)
      .filter((e) => e.kind === 'message')
      .map((e) => String(e.label))
      .sort();

  it('dersteki altı oku aynı yazılarla yeniden üretir', () => {
    expect(labels(run(http, http.lab!.lesson).last)).toEqual(labels(resolveStates(http.timeline).at(-1) ?? {}));
  });

  it('bağlantı her cevaptan sonra kapanırsa ikinci dosya için yeni el sıkışma olur', () => {
    const { last, term } = run(http, { baglanti: 'kisa', onbellek: 'yok', sayfa: 'var', lost: [] });
    expect(labels(last).filter((l) => l === 'SYN')).toHaveLength(2);
    expect(term('terminal-curl')).toContain('Connection: close');
  });

  it('önbellekteki dosya için 304, olmayan sayfa için 404 döner', () => {
    expect(labels(run(http, { baglanti: 'kalici', onbellek: 'var', sayfa: 'var', lost: [] }).last)).toContain('304 Not Modified');
    expect(labels(run(http, { baglanti: 'kalici', onbellek: 'yok', sayfa: 'yok', lost: [] }).last)).toContain('404 Not Found');
  });
});

describe('e-posta deneyi', () => {
  it('dersteki SMTP konuşmasını aynı satırlarla yeniden üretir', () => {
    expect(labelsOf(run(mail, mail.lab!.lesson).last)).toEqual(labelsOf(resolveStates(mail.timeline).at(-1) ?? {}));
  });

  it('alıcı yoksa 550 gelir, DATA gönderilmez, ileti geri döner', () => {
    const { last, term } = run(mail, { alici: 'yok', tls: 'yok', kara: 'yok', lost: [] });
    expect(labelsOf(last)).toContain('550 User unknown');
    expect(labelsOf(last)).not.toContain('DATA');
    expect(term('terminal-gonderen')).toContain('status=bounced');
  });

  it('STARTTLS sonrası satırlar şifreli, kara listedeki gönderen karşılamada reddedilir', () => {
    expect(labelsOf(run(mail, { alici: 'var', tls: 'var', kara: 'yok', lost: [] }).last)).toEqual(expect.arrayContaining(['ClientHello', 'TLS: MAIL FROM']));
    expect(labelsOf(run(mail, { alici: 'var', tls: 'yok', kara: 'var', lost: [] }).last)).toContain('554 blocked');
  });
});

describe('soket deneyi', () => {
  it('dersteki TCP konuşmasını aynı oklarla yeniden üretir', () => {
    expect(labelsOf(run(sock, sock.lab!.lesson).last)).toEqual(labelsOf(resolveStates(sock.timeline).at(-1) ?? {}));
  });

  it('UDP de el sıkışma ve FIN yok, kapalı sunucuda TCP reddedilir, UDP zaman aşımına düşer', () => {
    expect(labelsOf(run(sock, { protokol: 'udp', sunucu: 'calisiyor', lost: [] }).last)).toEqual(['MERHABA', 'merhaba']);
    expect(run(sock, { protokol: 'tcp', sunucu: 'kapali', lost: [] }).term('terminal-istemci')).toContain('ConnectionRefusedError');
    expect(run(sock, { protokol: 'udp', sunucu: 'kapali', lost: [] }).term('terminal-istemci')).toContain('TimeoutError');
  });
});

const TCP_LOSSES = [[], ['syn.1'], ['synack.1'], ['ack.1'], ['fin-a.1'], ['ackfin-a.1'], ['fin-b.1'], ['ackfin-b.1'], ['syn.1', 'synack.1'], ['ackfin-b.1', 'ackfin-b.2'], ['rst.1']];
const UDP_LOSSES = [[], ['q0.1'], ['r0.1'], ['q0.1', 'q0.2'], ['q1.1', 'r2.1'], ['q0.1', 'r0.2', 'q0.3']];
const cases: [string, SequenceTopic, SeqParams][] = [
  ...['listen', 'closed'].flatMap((server) => ['client', 'server'].flatMap((closer) => TCP_LOSSES.map((lost): [string, SequenceTopic, SeqParams] => [`tcp ${server} ${closer} ${lost.join(',') || 'kayıpsız'}`, tcp, { server, closer, lost }]))),
  ...[200, 400, 800].flatMap((buffer) =>
    ['durdu', 'yavas', 'hizli'].flatMap((read) =>
      [3, 6].flatMap((segments) =>
        [[], ['ack.1'], ['upd.1'], ['probe.1'], ['pack.1'], ['ack.1', 'upd.1']].map((lost): [string, SequenceTopic, SeqParams] => [`akış ${buffer} ${read} ${segments} ${lost.join(',') || 'kayıpsız'}`, flow, { buffer, read, segments, lost }]),
      ),
    ),
  ),
  ...['var', 'yok'].flatMap((alici) =>
    ['yok', 'var'].flatMap((tls) => ['yok', 'var'].map((kara): [string, SequenceTopic, SeqParams] => [`mail ${alici} ${tls} ${kara}`, mail, { alici, tls, kara, lost: [] }])),
  ),
  ...['tcp', 'udp'].flatMap((protokol) => ['calisiyor', 'kapali'].map((sunucu): [string, SequenceTopic, SeqParams] => [`soket ${protokol} ${sunucu}`, sock, { protokol, sunucu, lost: [] }])),
  ...['kalici', 'kisa'].flatMap((baglanti) =>
    ['yok', 'var'].flatMap((onbellek) =>
      ['var', 'yok'].map((sayfa): [string, SequenceTopic, SeqParams] => [`http ${baglanti} ${onbellek} ${sayfa}`, http, { baglanti, onbellek, sayfa, lost: [] }]),
    ),
  ),
  ...['cevap', 'sessiz'].flatMap((router) =>
    ['port', 'firewall'].flatMap((sunucu) =>
      [[], ['p1.1'], ['r1.1'], ['p2.1'], ['r2.1'], ['p1.1', 'p2.1'], ['r2.1', 'p3.1']].map((lost): [string, SequenceTopic, SeqParams] => [`trace ${router} ${sunucu} ${lost.join(',') || 'kayıpsız'}`, trace, { router, sunucu, lost }]),
    ),
  ),
  ...['var', 'yok'].flatMap((gelen) =>
    ['yok', 'var'].flatMap((yonlendirme) =>
      [[], ['syn-ic.1'], ['syn-dis.1'], ['synack-dis.1'], ['synack-ic.1'], ['syn-ic.1', 'syn-ic.2', 'syn-ic.3'], ['synack-dis.1', 'syn-dis.2']].map((lost): [string, SequenceTopic, SeqParams] => [`nat ${gelen} ${yonlendirme} ${lost.join(',') || 'kayıpsız'}`, nat, { gelen, yonlendirme, lost }]),
    ),
  ),
  ...['open', 'closed'].flatMap((server) =>
    ['ack', 'nak'].flatMap((renew) =>
      [[], ['discover.1'], ['offer.1'], ['request.1'], ['ack.1'], ['renew.1'], ['renewack.1'], ['offer.1', 'offer.2'], ['renew.1', 'renew.2', 'renew.3'], ['request.1', 'ack.2']].map((lost): [string, SequenceTopic, SeqParams] => [`dhcp ${server} ${renew} ${lost.join(',') || 'kayıpsız'}`, dhcp, { server, renew, lost }]),
    ),
  ),
  ...['open', 'closed'].flatMap((port) => [1, 2, 3].flatMap((queries) => UDP_LOSSES.map((lost): [string, SequenceTopic, SeqParams] => [`udp ${port} ${queries} ${lost.join(',') || 'kayıpsız'}`, udp, { port, queries, lost }]))),
];

it(`${cases.length} deney ayarının her adımı geçerli, metinleri eksiksiz ve hiçbir şey üst üste binmiyor`, () => {
  const problems: string[] = [];
  for (const [name, topic, p] of cases) {
    const { r, states, keys } = run(topic, p);
    // Her adımın kendi başlığı olmalı; başlıksız adım adım çubuğunda Devam diye görünür.
    for (const x of r.texts.filter((y) => y.title.key === 'b-devam')) problems.push(`${name.split(' ')[0]}: başlıksız adım: ${x.body.map((b) => b.key).join(',')}`);
    if (topic === flow && !keys.includes('akis-son')) problems.push(`${name}: veri ulaşmadı`);
    for (const f of Object.values(r.frames)) expect(() => encodeFrame(f)).not.toThrow();
    const names = Object.fromEntries(topic.sequence.lanes.map((l) => [l.id, l.id]));
    states.forEach((s, i) => {
      for (const e of validateSequence(r.spec, s, Object.keys(r.frames))) problems.push(`${name} adım ${i}: ${e}`);
      for (const narrow of [false, true]) {
        const l = sequenceLayout(r.spec, narrow);
        const shapes = sequenceShapes(r.spec, l, sequenceView(s), names);
        for (const o of findOverlaps(shapes)) problems.push(`${name} adım ${i} ${narrow ? 'dar' : 'geniş'}: ${o.join(' ve ')}`);
        for (const o of sequenceOutOfBounds(l, shapes)) problems.push(`${name} adım ${i}: dışarıda ${o}`);
      }
    });
    for (const lang of ['tr', 'en'] as const) {
      for (const part of [...r.texts.flatMap((t) => [t.title, ...t.body]), ...Object.values(r.frameNames)]) {
        try {
          const text = renderPart(part, seqLabTexts[lang].steps, { istemci: 'İstemci', sunucu: 'Sunucu' }, seqLabTexts[lang].and);
          if (/\{\w+\}/.test(text) || STYLE.test(text)) problems.push(`${name} ${lang} ${part.key}: ${text}`);
        } catch (e) {
          problems.push(`${name} ${lang}: ${(e as Error).message}`);
        }
      }
    }
  }
  expect([...new Set(problems.map((x) => x.replace(/ adım \d+/, '')))].slice(0, 40)).toEqual([]);
}, 120_000);
