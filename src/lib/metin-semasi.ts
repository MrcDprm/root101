import { z } from 'astro/zod';

const required = z.string().trim().min(1, 'boş olamaz');

// Bir konunun bir dildeki metinleri. Adım kimlikleri konu.ts'deki adımlarla aynı olmalı; bunu testler denetler.
export const topicTextSchema = z.object({
  baslik: required,
  terim: required,
  karsilik: required,
  tanim: required,
  adimlar: z.record(z.string(), z.object({ baslik: required, metin: required })),
});

export type TopicText = z.infer<typeof topicTextSchema>;
