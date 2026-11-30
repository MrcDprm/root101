import type { SceneState } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';
import { describe, expect, it } from 'vitest';
import { frameToScene, macRows, terminals, translateLabels, validateFrame } from '../src/lib/ag.ts';

const base: SceneSpec = {
  width: 100,
  height: 100,
  projection: { scale: 10, originX: 50, originY: 10 },
  desk: { w: 4, d: 4 },
  devices: [
    { id: 'switch', kind: 'switch', x: 0, y: 0 },
    { id: 'a', kind: 'laptop', x: 1, y: 1 },
  ],
  cables: [{ id: 'k', from: 'a', to: 'switch', route: [[0, 0, 0], [1, 1, 0]], color: 'blue' }],
  packets: [],
  tags: [],
};

describe('frameToScene', () => {
  it('paketleri, LED leri ve ekranı sahneye taşır', () => {
    const frame: SceneState = {
      p: { kind: 'packet', cable: 'k', t: 0.5, color: '#ffffff', label: 'ARP ?', opacity: 0.4 },
      l: { kind: 'led', device: 'switch', port: 3, state: 'blink' },
      e: { kind: 'screen', device: 'a', mode: 'done' },
    };
    const spec = frameToScene(base, frame);
    expect(spec.packets).toEqual([{ id: 'p', cable: 'k', t: 0.5, color: '#ffffff', scale: 1, opacity: 0.4, label: 'ARP ?' }]);
    expect(spec.devices[0]?.leds?.[2]).toBe('blink');
    expect(spec.devices[0]?.leds?.[0]).toBe('off');
    expect(spec.devices[1]?.screen).toBe('done');
  });

  it('geçersiz LED ve ekran değerlerini yok sayar', () => {
    const spec = frameToScene(base, {
      l: { kind: 'led', device: 'switch', port: 2, state: 'yanik' },
      e: { kind: 'screen', device: 'a', mode: 'bozuk' },
    });
    expect(spec.devices[0]?.leds?.[1]).toBe('off');
    expect(spec.devices[1]?.screen).toBeUndefined();
  });

  it('kasa hub olarak işaretlenince yalnızca o adımda hub çizilir', () => {
    expect(frameToScene(base, { m: { kind: 'model', device: 'switch', model: 'hub' } }).devices[0]?.model).toBe('hub');
    expect(frameToScene(base, { m: { kind: 'model', device: 'switch', model: 'switch' } }).devices[0]?.model).toBeUndefined();
    expect(frameToScene(base, {}).devices[0]?.model).toBeUndefined();
  });

  it('paket etiketini dil dosyasındaki karşılığıyla değiştirir, karşılığı olmayanı olduğu gibi bırakır', () => {
    const spec = frameToScene(base, {
      p: { kind: 'packet', cable: 'k', t: 0.5, color: '#fff', label: 'cevap' },
      q: { kind: 'packet', cable: 'k', t: 0.9, color: '#fff', label: 'ping' },
    });
    expect(translateLabels(spec, { cevap: 'reply' }).packets.map((p) => p.label)).toEqual(['reply', 'ping']);
  });
});

describe('macRows ve terminals', () => {
  it('tablo satırlarını port sırasıyla verir, belirmekte olanı geçişin ortasına kadar göstermez', () => {
    const rows = macRows({
      b: { kind: 'mac', port: 6, mac: 'bb', device: 'B' },
      a: { kind: 'mac', port: 3, mac: 'aa', device: 'A' },
      c: { kind: 'mac', port: 1, mac: 'cc', device: 'C', opacity: 0.3 },
    });
    expect(rows.map((r) => r.port)).toEqual([3, 6]);
  });

  it('terminal metnini satırlara böler', () => {
    expect(terminals({ t: { kind: 'terminal', title: 'A', text: 'bir\niki', highlight: 1 } })).toEqual([
      { id: 't', title: 'A', lines: ['bir', 'iki'], highlight: 1 },
    ]);
  });
});

describe('validateFrame', () => {
  it('hatalı konu verisini açık mesajlarla raporlar', () => {
    const errors = validateFrame(base, {
      p: { kind: 'packet', cable: 'yok', t: 2, color: '#fff' },
      l: { kind: 'led', device: 'switch', port: 9, state: 'on' },
      x: { kind: 'bilinmeyen' },
      m: { kind: 'model', device: 'a', model: 'router' },
    });
    expect(errors).toEqual([
      'p: kablo yok',
      'p: t 0 ile 1 arasında olmalı',
      'l: port 1 ile 8 arasında olmalı',
      'x: bilinmeyen tür bilinmeyen',
      'm: switch yok',
      'm: model hub ya da switch olmalı',
    ]);
  });

  it('doğru veride hata vermez', () => {
    expect(validateFrame(base, { p: { kind: 'packet', cable: 'k', t: 1, color: '#fff' } })).toEqual([]);
    expect(validateFrame(base, { p: { kind: 'packet', cable: 'k', t: 1, color: '#fff', frame: 'istek' } }, ['istek'])).toEqual([]);
    expect(validateFrame(base, { p: { kind: 'packet', cable: 'k', t: 1, color: '#fff', frame: 'yok' } }, ['istek'])).toEqual(['p: çerçeve tanımı yok']);
  });
});
