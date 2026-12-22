import { applyPatch, findOverlaps, resolveStates, type SceneState } from '@root101/cekirdek';
import { outOfBounds, sceneShapes } from '@root101/cizim';
import { describe, expect, it } from 'vitest';
import arpTopic from '../icerik/ag/04-veri-bagi/arp/konu.ts';
import hubSwitchTopic from '../icerik/ag/04-veri-bagi/hub-switch/konu.ts';
import macTableTopic from '../icerik/ag/04-veri-bagi/mac-tablosu/konu.ts';
import { DESK_LAB, DESK_SCENE } from '../icerik/ag/04-veri-bagi/masa.ts';
import { frameToScene, macRows, terminals, translateLabels, validateFrame } from '../src/lib/ag.ts';
import { encodeFrame } from '../src/lib/cerceve.ts';
import { arpRows, labFromScene, localNumbers, renderPart, runLab, SPARE, type LabAction, type LabRun } from '../src/lib/deney.ts';
import { labTexts } from '../src/i18n/deney.ts';
import type { NetworkTopic, SceneTopic } from '../src/lib/konu.ts';

const desk = (t: NetworkTopic): SceneTopic => {
  if (t.kind !== 'masa') throw new Error('masa konusu değil');
  return t;
};
const arp = desk(arpTopic);
const hubSwitch = desk(hubSwitchTopic);
const macTable = desk(macTableTopic);

// Bir sahne durumundan bir işlemi çalıştırır ve üretilen adımların durumlarını verir.
function play(base: SceneState, action: LabAction, prefix = 'd1') {
  const run = runLab(DESK_LAB, base, action, prefix);
  const states: SceneState[] = [];
  let s = base;
  for (const step of run.steps) {
    s = applyPatch(s, step.patch ?? {});
    states.push(s);
  }
  return { run, states, end: states[states.length - 1] ?? base };
}

const lessonStart = (topic: SceneTopic) => resolveStates(topic.timeline)[0] ?? {};
const ARP_START = lessonStart(arp);
const HUB_START = lessonStart(hubSwitch);
const keys = (run: LabRun) => run.texts.flatMap((t) => [t.title.key, ...t.body.map((b) => b.key)]);
const terminalText = (s: SceneState, id: string) => terminals(s).find((t) => t.id === `terminal-${id}`)?.lines.join('\n') ?? '';

describe('masa deneyi', () => {
  it('önbellekler boşken ping önce ARP ile sorar, switch iki cihazı da öğrenir', () => {
    const { run, end } = play(ARP_START, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] });
    expect(keys(run)).toContain('gonder-arpReq');
    expect(keys(run)).toContain('switch-yayin');
    expect(keys(run)).toContain('switch-ilet');
    expect(terminalText(end, 'a')).toContain('64 bytes from 192.168.1.20');
    expect(macRows(end).map((r) => r.port)).toEqual([3, 6]);
    expect(arpRows(end).map((r) => `${r.device}>${r.ip}`)).toEqual(['a>192.168.1.20', 'b>192.168.1.10']);
  });

  it('MAC adresi biliniyorsa ARP sorulmaz', () => {
    const { run } = play(lessonStart(macTable), { type: 'ping', pairs: [{ from: 'a', to: 'b' }] });
    expect(keys(run)).not.toContain('gonder-arpReq');
    expect(keys(run)).toContain('switch-bilinmeyen');
  });

  it('hub ile iki cihaz aynı anda gönderirse çakışır, sonra sırayla yeniden dener ve ikisi de cevap alır', () => {
    const { run, end } = play(HUB_START, { type: 'ping', pairs: [{ from: 'a', to: 'b' }, { from: 'sunucu', to: 'router' }] });
    expect(keys(run)).toContain('cakisma');
    expect(keys(run)).toContain('yeniden');
    expect(keys(run)).not.toContain('switch-ogren');
    expect(terminalText(end, 'a')).toContain('64 bytes');
    expect(terminalText(end, 'sunucu')).toContain('64 bytes');
  });

  it('switch ile aynı anda gönderilenler çakışmaz', () => {
    const asSwitch = play(HUB_START, { type: 'model', model: 'switch' }).end;
    const { run, end } = play(asSwitch, { type: 'ping', pairs: [{ from: 'a', to: 'b' }, { from: 'sunucu', to: 'router' }] }, 'd2');
    expect(keys(run)).not.toContain('cakisma');
    expect(terminalText(end, 'a')).toContain('64 bytes');
    expect(terminalText(end, 'sunucu')).toContain('64 bytes');
  });

  it('boştaki adrese ping ARP cevabı alamaz', () => {
    const { run, end } = play(ARP_START, { type: 'ping', pairs: [{ from: 'a', to: SPARE }] });
    expect(keys(run)).toContain('sonuc-arp');
    expect(terminalText(end, 'a')).toContain('Destination Host Unreachable');
  });

  it('hedefin kablosu çıkarılınca ping zaman aşımına uğrar, switch o porttaki kaydı siler', () => {
    const learned = play(ARP_START, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }).end;
    const unplugged = play(learned, { type: 'plug', host: 'b', plugged: false }, 'd2').end;
    expect(macRows(unplugged).map((r) => r.port)).toEqual([3]);
    expect(labFromScene(DESK_LAB, unplugged).out.has('b')).toBe(true);
    const { run, end } = play(unplugged, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }, 'd3');
    expect(keys(run)).toContain('sonuc-timeout');
    expect(terminalText(end, 'a')).toContain('100% packet loss');
    const back = play(end, { type: 'plug', host: 'b', plugged: true }, 'd4').end;
    expect(terminalText(play(back, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }, 'd5').end, 'a')).toContain('64 bytes');
  });

  it('kablosu çıkık cihaz hiç gönderemez', () => {
    const unplugged = play(ARP_START, { type: 'plug', host: 'a', plugged: false }).end;
    const { run, end } = play(unplugged, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }, 'd2');
    expect(run.steps).toHaveLength(2);
    expect(terminalText(end, 'a')).toContain('Network is unreachable');
  });

  it('300 saniye beklenince kayıtlar yaşlanıp silinir; hub takılınca tablo kalmaz', () => {
    const learned = play(ARP_START, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }).end;
    expect(macRows(play(learned, { type: 'wait', seconds: 300 }, 'd2').end)).toEqual([]);
    expect(macRows(play(learned, { type: 'model', model: 'hub' }, 'd2').end)).toEqual([]);
    expect(macRows(play(learned, { type: 'clearTable' }, 'd2').end)).toEqual([]);
  });

  it('ARP önbelleği silinince yeniden sorulur', () => {
    const learned = play(ARP_START, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }).end;
    const cleared = play(learned, { type: 'clearArp', host: 'a' }, 'd2').end;
    expect(arpRows(cleared).filter((r) => r.device === 'a')).toEqual([]);
    expect(keys(play(cleared, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }, 'd3').run)).toContain('gonder-arpReq');
  });

  it('B, A nın adresini bilmiyorsa ping isteğine cevap vermeden önce ARP ile sorar', () => {
    const base = play(lessonStart(macTable), { type: 'clearArp', host: 'b' }).end;
    const { run, end } = play(base, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }, 'd2');
    expect(keys(run)).toContain('al-echoReq-arp');
    expect(terminalText(end, 'a')).toContain('64 bytes');
  });
});

// Kullanıcının yapabileceği senaryolar; her birinin her adımı geçerli olmalı, iki dilde de hiçbir şey üst üste binmemeli.
const SCENARIOS: readonly (readonly LabAction[])[] = [
  [{ type: 'ping', pairs: [{ from: 'a', to: 'b' }] }],
  [{ type: 'ping', pairs: [{ from: 'b', to: 'router' }] }],
  [{ type: 'ping', pairs: [{ from: 'router', to: 'sunucu' }] }],
  [{ type: 'ping', pairs: [{ from: 'sunucu', to: SPARE }] }],
  [{ type: 'ping', pairs: [{ from: 'a', to: 'b' }, { from: 'sunucu', to: 'router' }] }],
  [{ type: 'model', model: 'hub' }, { type: 'ping', pairs: [{ from: 'a', to: 'b' }, { from: 'sunucu', to: 'router' }] }],
  [{ type: 'model', model: 'hub' }, { type: 'ping', pairs: [{ from: 'a', to: 'b' }, { from: 'b', to: 'sunucu' }, { from: 'router', to: 'a' }] }],
  [{ type: 'plug', host: 'b', plugged: false }, { type: 'ping', pairs: [{ from: 'a', to: 'b' }] }],
  [{ type: 'ping', pairs: [{ from: 'a', to: 'b' }] }, { type: 'plug', host: 'sunucu', plugged: false }, { type: 'ping', pairs: [{ from: 'router', to: 'sunucu' }] }],
  [{ type: 'ping', pairs: [{ from: 'a', to: 'b' }] }, { type: 'wait', seconds: 300 }, { type: 'clearArp', host: 'a' }, { type: 'clearTable' }],
];
const STARTS = [
  ['arp', arp],
  ['mac-tablosu', macTable],
  ['hub-switch', hubSwitch],
] as const;
const STYLE = /[()"“”«»âÂ]/;

describe.each(STARTS)('%s dersinin her adımından deney', (_name, topic) => {
  const lessonStates = resolveStates(topic.timeline);
  it.each(SCENARIOS.map((s, i) => [i + 1, s] as const))('%i. senaryo geçerli ve hiçbir şey üst üste binmiyor', (_i, scenario) => {
    const problems: string[] = [];
    // Dersin ilk, ortadaki ve son adımından dallanılır.
    for (const k of [0, Math.floor(lessonStates.length / 2), lessonStates.length - 1]) {
      let state = lessonStates[k] ?? {};
      scenario.forEach((action, n) => {
        const { run, states } = play(state, action, `d${n + 1}`);
        for (const f of Object.values(run.frames)) expect(() => encodeFrame(f)).not.toThrow();
        states.forEach((s, j) => {
          const where = `adım ${k} işlem ${n + 1} deney adımı ${j + 1}`;
          for (const e of validateFrame(DESK_SCENE, s, Object.keys({ ...topic.frames, ...run.frames }))) problems.push(`${where}: ${e}`);
          for (const lang of ['tr', 'en'] as const) {
            const spec = translateLabels(frameToScene(DESK_SCENE, s), labTexts[lang].labels);
            const shapes = sceneShapes(spec);
            for (const o of findOverlaps(shapes)) problems.push(`${where} ${lang}: ${o.join(' ve ')}`);
            for (const o of outOfBounds(spec, shapes)) problems.push(`${where} ${lang}: dışarıda ${o}`);
          }
        });
        state = states[states.length - 1] ?? state;
      });
    }
    expect(problems).toEqual([]);
    // Yalnız işlemci harcar: tek başına yaklaşık bir saniye, bütün testler aynı anda koşarken 5 saniyeyi aşabilir.
  }, 20_000);
});

describe('deney metinleri', () => {
  it('üretilen her metin anahtarı iki dilde de var, yazım kurallarına uyuyor ve yeri boş kalmıyor', () => {
    const names = { a: 'Bilgisayar A', b: 'Bilgisayar B', router: 'Router', sunucu: 'Sunucu' };
    const problems: string[] = [];
    let state: SceneState = ARP_START;
    for (const action of SCENARIOS.flat()) {
      const { run, end } = play(state, action);
      const parts = [...run.texts.flatMap((t) => [t.title, ...t.body]), ...Object.values(run.frameNames)];
      for (const lang of ['tr', 'en'] as const) {
        for (const part of parts) {
          try {
            const text = renderPart(part, labTexts[lang].steps, names, labTexts[lang].and);
            if (/\{\w+\}/.test(text)) problems.push(`${lang} ${part.key}: doldurulmamış yer`);
            if (STYLE.test(text)) problems.push(`${lang} ${part.key}: yazım kuralı`);
          } catch (e) {
            problems.push(`${lang}: ${(e as Error).message}`);
          }
        }
      }
      state = end;
    }
    expect(problems).toEqual([]);
    expect(Object.keys(labTexts.en.steps).sort()).toEqual(Object.keys(labTexts.tr.steps).sort());
  });

  it('listeleri dile göre birleştirir', () => {
    const tr = renderPart({ key: 'hub-tekrar', vars: { portlar: '1|6|8' } }, labTexts.tr.steps, {}, labTexts.tr.and);
    expect(tr).toContain('port 1, 6 ve 8');
    const en = renderPart({ key: 'drop-arp-cok', vars: { cihazlar: '@router|@sunucu' } }, labTexts.en.steps, { router: 'Router', sunucu: 'Server' }, labTexts.en.and);
    expect(en).toContain('Router and Server drop');
  });
});

describe('Türkçe sayılar', () => {
  it('ondalık nokta virgül olur, IP adresi ve sürüm numarası olduğu gibi kalır', () => {
    expect(localNumbers('TLS 1.2, TLS 1.3, HTTP/1.1 ve CVSS 3.1', 'tr')).toBe('TLS 1.2, TLS 1.3, HTTP/1.1 ve CVSS 3.1');
    expect(localNumbers('62.5 ms ve 0.25', 'tr')).toBe('62,5 ms ve 0,25');
    expect(localNumbers('oran 3.5.', 'tr')).toBe('oran 3,5.');
    expect(localNumbers('192.168.1.1 ve 85.10.1.7 → :443', 'tr')).toBe('192.168.1.1 ve 85.10.1.7 → :443');
    expect(localNumbers('10.0.0.0/8, v1.2.3', 'tr')).toBe('10.0.0.0/8, v1.2.3');
    expect(localNumbers('62.5', 'en')).toBe('62.5');
  });
});
