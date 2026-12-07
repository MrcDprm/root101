import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/gecikme.ts';

// Bir paket Y1'den 1000 km'lik, 10 Mbit/s'lik bir hatla Y2'ye gider; yolda dört gecikme yaşar: işleme, kuyruk, iletim
// ve yayılma. Sonunda ortalama kuyruk gecikmesinin trafik yoğunluğuyla nasıl büyüdüğü çizilir. Adımlar
// src/lib/gecikme.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'gecikme',
  course: 'ag',
  slug: 'gecikme-turleri',
  textPath: 'ag/01-temeller/gecikme-turleri',
  requires: ['paket-devre-anahtarlama'],
  related: ['bant-genisligi', 'icmp-traceroute', 'tikaniklik-kontrolu', 'akis-kontrolu'],
  timeline,
});
