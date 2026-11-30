import { findOverlaps, resolveStates, type SceneState } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import gbnTopic from '../icerik/ag/04-veri-bagi/akis-hata-kontrolu/konu.ts';
import tcpTopic from '../icerik/ag/06-tasima/guvenilir-iletim/konu.ts';
import { encodeFrame } from '../src/lib/cerceve.ts';
import { renderPart } from '../src/lib/deney.ts';
import type { NetworkTopic, SequenceTopic } from '../src/lib/konu.ts';
import { runReliable, type ReliableLab, type ReliableParams } from '../src/lib/sira-deney.ts';
import { sequenceLayout, sequenceOutOfBounds, sequenceShapes, sequenceView, validateSequence } from '../src/lib/sira.ts';
import { seqLabTexts } from '../src/i18n/sira-deney.ts';

const seq = (t: NetworkTopic): SequenceTopic => {
  if (t.kind !== 'sira' || !t.lab) throw new Error('deneyli sıra konusu değil');
  return t;
};
const gbn = seq(gbnTopic);
const tcp = seq(tcpTopic);
const relLab = (t: SequenceTopic): ReliableLab => {
  if (t.lab?.kind !== 'reliable') throw new Error('güvenilir iletim deneyi değil');
  return t.lab;
};
const STYLE = /[()"“”«»âÂ]/;

// Dersteki okların deney kimlikleri, çiziliş sırasıyla.
const lessonKeys = (topic: SequenceTopic) =>
  Object.values(resolveStates(topic.timeline).at(-1) ?? {})
    .filter((e) => e.kind === 'message')
    .sort((a, b) => Number(a.start) - Number(b.start))
    .map((e) => String(e.lab));

const runKeys = (topic: SequenceTopic, p: ReliableParams) => {
  const run = runReliable(relLab(topic), p, topic.sequence, 'd');
  const last = resolveStates(run.timeline as never).at(-1) ?? {};
  return Object.values(last)
    .filter((e) => e.kind === 'message')
    .sort((a, b) => Number(a.start) - Number(b.start) || String(a.from).localeCompare(String(b.from)))
    .map((e) => String(e.lab));
};

describe('güvenilir iletim deneyi', () => {
  it('Go-Back-N dersini aynı oklarla ve aynı zamanlarla yeniden üretir', () => {
    const run = runReliable(relLab(gbn), relLab(gbn).lesson as ReliableParams, gbn.sequence, 'd');
    const lesson = resolveStates(gbn.timeline).at(-1) ?? {};
    const startOf = (s: SceneState) => Object.fromEntries(Object.values(s).filter((e) => e.kind === 'message').map((e) => [String(e.lab), Number(e.start)]));
    expect(startOf(resolveStates(run.timeline as never).at(-1) ?? {})).toEqual(startOf(lesson));
  });

  it('TCP dersindeki gönderimleri aynı sırayla yeniden üretir', () => {
    expect(runKeys(tcp, relLab(tcp).lesson as ReliableParams).sort()).toEqual(lessonKeys(tcp).sort());
  });

  it('Go-Back-N zaman aşımında penceredeki her şeyi, Selective Repeat yalnızca kaybı yeniden gönderir', () => {
    const p = { window: 3, count: 4, lost: ['d1.1'] };
    expect(runKeys(gbn, { ...p, mode: 'gbn' }).filter((k) => k.endsWith('.2') && k.startsWith('d'))).toEqual(['d1.2', 'd2.2', 'd3.2']);
    expect(runKeys(gbn, { ...p, mode: 'sr' }).filter((k) => k.endsWith('.2') && k.startsWith('d'))).toEqual(['d1.2']);
  });

  it('TCP üç yinelenen onayda zamanlayıcıyı beklemeden yeniden gönderir', () => {
    const run = runReliable(relLab(tcp), { mode: 'tcp', window: 4, count: 6, lost: ['d1.1'] }, tcp.sequence, 'd');
    expect(run.texts.flatMap((t) => t.body.map((b) => b.key))).toContain('hizli-yeniden');
    expect(run.texts.flatMap((t) => t.body.map((b) => b.key))).not.toContain('zaman-tcp');
  });
});

// Bütün ayarlar ve kayıp düzenleri: her adım geçerli, her şey sonunda onaylanıyor, iki düzende de üst üste binen yok.
const LOSSES: readonly (readonly string[])[] = [[], ['d0.1'], ['d1.1'], ['a0.1'], ['d1.1', 'd2.1'], ['d1.1', 'd1.2'], ['a1.1', 'd2.1'], ['d0.1', 'a2.1', 'd3.1']];
describe.each([
  ['akis-hata-kontrolu', gbn],
  ['guvenilir-iletim', tcp],
] as const)('%s deneyinin her ayarı', (_name, topic) => {
  const lab = relLab(topic);
  const cases = lab.modes.flatMap((mode) => lab.windows.flatMap((window) => lab.counts.flatMap((count) => LOSSES.map((lost) => ({ mode, window, count, lost })))));
  it(`${cases.length} ayar geçerli, sonunda her şey onaylanıyor ve hiçbir şey üst üste binmiyor`, () => {
    const problems: string[] = [];
    for (const p of cases) {
      const name = `${p.mode} pencere ${p.window} sayı ${p.count} kayıp ${p.lost.join(',') || 'yok'}`;
      const run = runReliable(lab, p, topic.sequence, 'd');
      const states = resolveStates(run.timeline as never);
      const keys = run.texts.flatMap((t) => t.body.map((b) => b.key));
      if (!keys.includes('onay-son')) problems.push(`${name}: hepsi onaylanmadı`);
      for (const f of Object.values(run.frames)) expect(() => encodeFrame(f)).not.toThrow();
      const names = { [lab.sender]: 'Gönderen', [lab.receiver]: 'Alıcı' };
      states.forEach((s, i) => {
        for (const e of validateSequence(run.spec, s, Object.keys(run.frames))) problems.push(`${name} adım ${i}: ${e}`);
        for (const narrow of [false, true]) {
          const l = sequenceLayout(run.spec, narrow);
          const shapes = sequenceShapes(run.spec, l, sequenceView(s), names);
          for (const o of findOverlaps(shapes)) problems.push(`${name} adım ${i} ${narrow ? 'dar' : 'geniş'}: ${o.join(' ve ')}`);
          for (const o of sequenceOutOfBounds(l, shapes)) problems.push(`${name} adım ${i}: dışarıda ${o}`);
        }
      });
      for (const lang of ['tr', 'en'] as const) {
        const parts = [...run.texts.flatMap((t) => [t.title, ...t.body]), ...Object.values(run.frameNames)];
        for (const part of parts) {
          const text = renderPart(part, seqLabTexts[lang].steps, {}, seqLabTexts[lang].and);
          if (/\{\w+\}/.test(text) || STYLE.test(text)) problems.push(`${name} ${lang} ${part.key}: ${text}`);
        }
      }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  }, 120_000);
});

it('sıra deneyi metinlerinin anahtarları iki dilde aynı', () => {
  expect(Object.keys(seqLabTexts.en.steps).sort()).toEqual(Object.keys(seqLabTexts.tr.steps).sort());
});
