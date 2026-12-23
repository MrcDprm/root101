import type { APIRoute } from 'astro';
import { pathIn, SITE_LANGS } from '../lib/yol.ts';
import { catalogTopics } from '../../icerik/katalog.ts';

// Site haritası: ana sayfa, ders eşleştirmesi ve katalog sırasıyla bütün konular, iki dilde. Her adres öteki
// dildeki karşılığını da bildirir.
export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('astro.config.mjs içinde site adresi yok');
  const urls = ['/', '/dersler/', ...catalogTopics.map((t) => `/${t.slug}/`)].flatMap((path) => {
    const at = (lang: (typeof SITE_LANGS)[number]) => new URL(pathIn(lang, path), site).href;
    const links = [...SITE_LANGS.map((l) => [l, at(l)]), ['x-default', at('tr')]].map(([l, href]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>`).join('');
    return SITE_LANGS.map((lang) => `  <url><loc>${at(lang)}</loc>${links}</url>`);
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
