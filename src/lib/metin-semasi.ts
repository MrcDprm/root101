import { z } from 'astro/zod';

const required = z.string().trim().min(1, 'boş olamaz');

const quizQuestion = z
  .object({
    soru: required,
    secenekler: z.array(required).min(2).max(5),
    dogru: z.number().int().min(0),
    aciklama: required,
  })
  .refine((q) => q.dogru < q.secenekler.length, { message: 'doğru cevabın sırası seçenek sayısını aşıyor', path: ['dogru'] });

// Bir konunun bir dildeki metinleri. Adım kimlikleri konu.ts'deki adımlarla aynı olmalı; bunu testler denetler.
export const topicTextSchema = z.object({
  baslik: required,
  terim: required,
  karsilik: required,
  tanim: required,
  zorluk: z.enum(['kolay', 'orta', 'zor']),
  // Dakika cinsinden okuma ve izleme süresi.
  sure: z.number().int().min(1).max(60),
  adimlar: z.record(z.string(), z.object({ baslik: required, metin: required })),
  cozumluSoru: z.object({ soru: required, adimlar: z.array(required).min(2), cevap: required }),
  sorular: z.array(quizQuestion).min(3).max(5),
  // Kitapta nerede: bölüm numarası baskısıyla doğrulanarak yazılır.
  // Bölümü olmayan kaynaklarda, örneğin bir RFC'de, bolum yazılmaz.
  kaynaklar: z.array(z.object({ eser: required, bolum: required.optional(), baslik: required })).min(1),
  // Sahnedeki cihazların adı ve bu konudaki rolü; bilgi kartı ve ekran okuyucu bunları kullanır.
  cihazlar: z.record(z.string(), z.object({ ad: required, rol: required })).default({}),
  // Paketlerin taşıdığı çerçevelerin adları, örneğin ARP isteği.
  cerceveler: z.record(z.string(), required).default({}),
  // Masa sahnesinde paketlerin üstündeki kısa etiketlerin bu dildeki karşılığı, örneğin cevap.
  etiketler: z.record(z.string(), required).default({}),
  // Sıra şemalarında cihazların girdiği durumların açıklaması, örneğin SYN-SENT.
  durumlar: z.record(z.string(), required).default({}),
  // Hesaplanan konular: bit satırlarının adları, girdi kutusunun etiketi ve ipucu, hata mesajları.
  satirlar: z.record(z.string(), required).default({}),
  // alanlar: birkaç sayıyla girilen konularda her sayı kutusunun etiketi.
  girdi: z.object({ etiket: required, ipucu: required, alanlar: z.record(z.string(), required).default({}) }).optional(),
  hatalar: z.record(z.string(), required).default({}),
});

export type TopicText = z.infer<typeof topicTextSchema>;
