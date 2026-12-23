import { expect, test } from '@playwright/test';
import { turkishLeft } from '../tests/bellek-ortak.ts';
import { catalogTopics } from '../icerik/katalog.ts';

const SITE = 'https://root101.miracdeprem.com';

test('konu, ana sayfa ve ders sayfası arama motorlarına açık; adres, kart ve JSON-LD doğru', async ({ request }) => {
  for (const path of ['/', '/dersler/', '/arp/', '/web-zafiyetleri/', '/en/', '/en/dersler/', '/en/arp/']) {
    const lang = path.startsWith('/en/') ? 'en' : 'tr';
    const base = path.replace(/^\/en/, '');
    const html = await (await request.get(path)).text();
    expect(html, path).not.toContain('noindex');
    expect(html).toContain(`<link rel="canonical" href="${SITE}${path}">`);
    expect(html).toContain(`<meta property="og:url" content="${SITE}${path}">`);
    expect(html).toMatch(new RegExp(`<html lang="${lang}"`));
    for (const [l, href] of [['tr', base], ['en', `/en${base}`], ['x-default', base]]) expect(html).toContain(`<link rel="alternate" hreflang="${l}" href="${SITE}${href}">`);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(description.length).toBeGreaterThan(20);
    const data = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1];
    if (base !== '/dersler/') expect(JSON.parse(data ?? '')['@context']).toBe('https://schema.org');
  }
  for (const card of ['/paylasim.png', '/paylasim-en.png']) expect((await request.get(card)).status()).toBe(200);
});

test('site haritası bütün konuları verir, robots.txt onu gösterir', async ({ request }) => {
  const map = await (await request.get('/sitemap.xml')).text();
  const urls = [...map.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]!);
  expect(urls).toEqual(['/', '/dersler/', ...catalogTopics.map((t) => `/${t.slug}/`)].flatMap((p) => [`${SITE}${p}`, `${SITE}/en${p}`]));
  // Her adres iki dildeki karşılığını bildirir.
  expect(map.match(/hreflang="en"/g)).toHaveLength(urls.length);
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  expect(robots).not.toContain('Disallow');
});

test('İngilizce sayfaların hiçbirinde Türkçe yazı kalmamış ve bağlantılar İngilizce kalıyor', async ({ request }) => {
  const pages = ['/en/', '/en/dersler/', ...catalogTopics.map((t) => `/en/${t.slug}/`)];
  const problems: string[] = [];
  await Promise.all(
    pages.map(async (path) => {
      const html = (await (await request.get(path)).text()).replace(/<(script|style)\b.*?<\/\1>/gs, '').replace(/<a class="dil".*?<\/a>/gs, '');
      const text = html.replace(/Miraç Deprem/g, '').replace(/<astro-island[^>]*>/g, '').replace(/<[^>]+>/g, '\n');
      for (const line of text.split('\n')) if (turkishLeft(line)) problems.push(`${path}: ${line.trim().slice(0, 80)}`);
      for (const m of html.matchAll(/<a [^>]*href="(\/[^"]*)"/g)) if (!m[1]!.startsWith('/en/')) problems.push(`${path} -> ${m[1]}`);
    }),
  );
  expect(problems).toEqual([]);
});
