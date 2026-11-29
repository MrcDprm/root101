import { defineTopic } from '@/lib/konu.ts';

// Çerçeve elle yazılmaz: src/lib/hesap/ethernet.ts kullanıcının yazdığı metinden kurar, dolguyu ve FCS'yi hesaplar.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'mac-ethernet',
  textPath: 'ag/04-veri-bagi/mac-ethernet',
  generator: 'ethernet',
  input: 'Merhaba',
  requires: ['kapsulleme', 'hat-kodlama'],
  related: ['arp', 'crc', 'mac-tablosu', 'csma-cd'],
});
