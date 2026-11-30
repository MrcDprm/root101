import { findOverlaps, resolveStates, type SceneState } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import tcpTopic from '../icerik/ag/06-tasima/tcp-baglanti/konu.ts';
import udpTopic from '../icerik/ag/06-tasima/udp/konu.ts';
import flowTopic from '../icerik/ag/06-tasima/akis-kontrolu/konu.ts';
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
  ...['open', 'closed'].flatMap((port) => [1, 2, 3].flatMap((queries) => UDP_LOSSES.map((lost): [string, SequenceTopic, SeqParams] => [`udp ${port} ${queries} ${lost.join(',') || 'kayıpsız'}`, udp, { port, queries, lost }]))),
];

it(`${cases.length} deney ayarının her adımı geçerli, metinleri eksiksiz ve hiçbir şey üst üste binmiyor`, () => {
  const problems: string[] = [];
  for (const [name, topic, p] of cases) {
    const { r, states, keys } = run(topic, p);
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
  expect([...new Set(problems.map((x) => x.replace(/ adım \d+/, '')))].slice(0, 20)).toEqual([]);
}, 120_000);
