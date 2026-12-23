import { expect, test } from '@playwright/test';
import { catalogTopics } from '../icerik/katalog.ts';

const SITE = 'https://root101.miracdeprem.com';

test('konu, ana sayfa ve ders sayfası arama motorlarına açık; adres, kart ve JSON-LD doğru', async ({ request }) => {
  for (const path of ['/', '/dersler/', '/arp/', '/web-zafiyetleri/']) {
    const html = await (await request.get(path)).text();
    expect(html, path).not.toContain('noindex');
    expect(html).toContain(`<link rel="canonical" href="${SITE}${path}">`);
    expect(html).toContain(`<meta property="og:url" content="${SITE}${path}">`);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(description.length).toBeGreaterThan(20);
    const data = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1];
    if (path !== '/dersler/') expect(JSON.parse(data ?? '')['@context']).toBe('https://schema.org');
  }
  const card = await request.get('/paylasim.png');
  expect(card.status()).toBe(200);
});

test('site haritası bütün konuları verir, robots.txt onu gösterir', async ({ request }) => {
  const map = await (await request.get('/sitemap.xml')).text();
  const urls = [...map.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]!);
  expect(urls).toEqual([`${SITE}/`, `${SITE}/dersler/`, ...catalogTopics.map((t) => `${SITE}/${t.slug}/`)]);
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  expect(robots).not.toContain('Disallow');
});
