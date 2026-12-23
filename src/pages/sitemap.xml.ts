import type { APIRoute } from 'astro';
import { catalogTopics } from '../../icerik/katalog.ts';

// Site haritası: ana sayfa, ders eşleştirmesi ve katalog sırasıyla bütün konular.
export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('astro.config.mjs içinde site adresi yok');
  const urls = ['/', '/dersler/', ...catalogTopics.map((t) => `/${t.slug}/`)].map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
