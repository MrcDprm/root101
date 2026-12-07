import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/haberlesme.ts';

// Kaynak, verici, kanal ve gürültü kaynağı, alıcı, hedef. Adımlar elle yazılmaz: src/lib/haberlesme.ts OK mesajını
// ASCII bitlerine ve gerilime çevirir, kanala gürültü ekler, alıcının ölçümlerini benzetir. Son adımda aynı mesaj
// ani bir parazitle yeniden gönderilir ve bir bit ters okunur.
const { timeline } = lesson();

export default defineTopic({
  kind: 'haberlesme',
  course: 'ag',
  slug: 'haberlesme-modeli',
  textPath: 'ag/01-temeller/haberlesme-modeli',
  related: ['analog-sayisal', 'hat-kodlama', 'kanal-kapasitesi', 'eslik-checksum', 'osi'],
  timeline,
});
