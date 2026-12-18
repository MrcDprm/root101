import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/klasik.ts';

// SALDIRIONDA ve ANANAS metinleri Sezar ve Vigenère şifreleriyle harf harf şifrelenir. Adımlar src/lib/klasik.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'klasik',
  course: 'guvenlik',
  slug: 'klasik-sifreler',
  textPath: 'guvenlik/15-simetrik/klasik-sifreler',
  requires: ['gizlilik-butunluk-erisilebilirlik'],
  related: ['xor-tek-kullanimlik', 'parola-saldirilari'],
  timeline,
});
