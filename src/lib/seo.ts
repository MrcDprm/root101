import { pageTexts } from '../i18n/sayfa.ts';
import type { SiteLang } from './yol.ts';

// Arama motorları ve paylaşım kartları için sayfa bilgileri. Site adresi astro.config.mjs'teki site değerinden gelir.
export const SITE_NAME = 'Root 101';
export const AUTHOR = { '@type': 'Person', name: 'Miraç Deprem', url: 'https://www.miracdeprem.com' } as const;
export const MAX_DESCRIPTION = 160;

// Konuyu anlatmaya yetmeyecek kadar kısa bir açıklamanın sınırı.
export const MIN_DESCRIPTION = 70;

// Konunun tanımı uzun bir paragraftır; meta açıklamaya sığan ilk cümleler alınır. Bu, tek kısa cümleyse ya da ilk
// cümle hiç sığmıyorsa metin sınıra kadar alınır; kelime ortasından kesilmez, sonuna üç nokta konur.
export function metaDescription(text: string, max = MAX_DESCRIPTION): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  // Ardından boşluk ve harf gelen nokta cümle sonudur; cümle inode gibi küçük harfle de başlayabilir. Rakamdan sonraki
  // noktada büyük harf aranır, çünkü 3. port bir sıra sayısıdır. 3.1 ya da 192.168.1.1 zaten bölünmez.
  const ends = [...clean.matchAll(/(?<!\d)[.?](?= \p{L})|[.?](?= \p{Lu})/gu)].map((m) => m.index + 1).filter((i) => i <= max);
  if ((ends.at(-1) ?? 0) >= Math.min(MIN_DESCRIPTION, max / 2)) return clean.slice(0, ends.at(-1));
  const cut = clean.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[.,;:?]$/, '')}…`;
}

// JSON-LD bir betik etiketinin içine yazılır; metindeki < etiketi kapatamasın diye kaçışlanır.
export const jsonLd = (data: object) => JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');

export interface TopicInfo {
  readonly lang: SiteLang;
  readonly url: string;
  readonly name: string;
  readonly description: string;
  readonly minutes: number;
  readonly home: string;
}
export const topicData = (t: TopicInfo) => ({
  '@graph': [
    {
      '@type': 'LearningResource',
      '@id': t.url,
      url: t.url,
      name: t.name,
      description: t.description,
      inLanguage: t.lang,
      learningResourceType: pageTexts[t.lang].resourceType,
      educationalLevel: pageTexts[t.lang].level,
      timeRequired: `PT${t.minutes}M`,
      isAccessibleForFree: true,
      license: 'https://creativecommons.org/licenses/by-sa/4.0/',
      author: AUTHOR,
      isPartOf: { '@type': 'Course', name: SITE_NAME, url: t.home },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE_NAME, item: t.home },
        { '@type': 'ListItem', position: 2, name: t.name, item: t.url },
      ],
    },
  ],
});
export const siteData = (lang: SiteLang, home: string, description: string) => ({
  '@type': 'Course',
  name: SITE_NAME,
  url: home,
  description,
  inLanguage: lang,
  isAccessibleForFree: true,
  license: 'https://creativecommons.org/licenses/by-sa/4.0/',
  provider: AUTHOR,
});
