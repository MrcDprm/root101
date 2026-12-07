import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/bant.ts';

// A aynı mesajı B'ye uydu ve fiberden gönderir. Adımlar elle yazılmaz: src/lib/bant.ts iki bağlantının iletim ve yayılma
// gecikmesini hesaplar, altı olayı zaman sırasına dizer; her adım bir olaydır, son adım etkin veri hızını karşılaştırır.
const { timeline } = lesson();

export default defineTopic({
  kind: 'bant',
  course: 'ag',
  slug: 'bant-genisligi',
  textPath: 'ag/01-temeller/bant-genisligi',
  requires: ['haberlesme-modeli'],
  related: ['gecikme-turleri', 'paket-devre-anahtarlama', 'kanal-kapasitesi', 'analog-sayisal'],
  timeline,
});
