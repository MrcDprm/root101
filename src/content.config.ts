import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { topicTextSchema } from './lib/metin-semasi.ts';

// Konuların dil dosyaları: icerik/<ders>/<ünite>/<konu>/<dil>.mdx
const konuMetinleri = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './icerik' }),
  schema: topicTextSchema,
});

export const collections = { konuMetinleri };
