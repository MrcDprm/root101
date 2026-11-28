import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Laptop, lighten, Packet, Router, Server, SIGNAL, Switch8, switchPort, SWITCH_SIZE, Tag } from '../src/index.ts';

const render = (el: ReturnType<typeof h>) => renderToStaticMarkup(h('svg', null, el));
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('Switch8', () => {
  it('sekiz port çizer', () => {
    const html = render(h(Switch8, { x: 0, y: 0 }));
    expect(count(html, 'data-port=')).toBe(8);
  });

  it('LED durumunu renge çevirir', () => {
    const html = render(h(Switch8, { x: 0, y: 0, leds: ['blink', 'on'] }));
    expect(html).toContain(SIGNAL.ledBlink);
    expect(html).toContain(SIGNAL.ledOn);
  });

  it('port bağlantı noktası ön yüzün önünde ve port sırasıyla sağa ilerler', () => {
    const p1 = switchPort(5, 5, 0);
    const p8 = switchPort(5, 5, 7);
    expect(p1[1]).toBeGreaterThan(5 + SWITCH_SIZE.d);
    expect(p8[0] - p1[0]).toBeCloseTo(4.9);
  });
});

describe('cihazlar', () => {
  it('her cihaz kendi işaretiyle çizilir', () => {
    for (const [el, name] of [
      [h(Laptop, { x: 0, y: 0 }), 'laptop'],
      [h(Router, { x: 0, y: 0 }), 'router'],
      [h(Server, { x: 0, y: 0 }), 'server'],
    ] as const) {
      expect(render(el)).toContain(`data-device="${name}"`);
    }
  });

  it('ekran durumu vurgulu satırın rengini değiştirir', () => {
    expect(render(h(Laptop, { x: 0, y: 0, screen: 'busy' }))).toContain(SIGNAL.request);
    expect(render(h(Laptop, { x: 0, y: 0, screen: 'done' }))).toContain(SIGNAL.reply);
  });

  it('kapalı sunucunun güç ışığı yanmaz', () => {
    expect(render(h(Server, { x: 0, y: 0, power: false }))).not.toContain(SIGNAL.power);
  });
});

describe('Packet ve Tag', () => {
  it('etiketsiz pakette yazı yok, etiketlide var', () => {
    expect(render(h(Packet, { at: [0, 0, 0], color: SIGNAL.request }))).not.toContain('<text');
    expect(render(h(Packet, { at: [0, 0, 0], color: SIGNAL.request, label: 'ARP ?' }))).toContain('ARP ?');
  });

  it('etiket metni kaçışlanır, HTML olarak yorumlanmaz', () => {
    const html = render(h(Tag, { anchor: [0, 0, 0], name: '<script>' }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('lighten rengi 0 ile 255 arasında tutar', () => {
    expect(lighten('#ffffff', 2)).toBe('rgb(255, 255, 255)');
    expect(lighten('#102030', 0)).toBe('rgb(0, 0, 0)');
  });
});
