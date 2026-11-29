import { defineTopic } from '@/lib/konu.ts';

// Kod sözcüğü elle yazılmaz: src/lib/hesap/hamming.ts veriden eşlik bitlerini, bozulan bitten sendromu hesaplar.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'hamming',
  textPath: 'ag/04-veri-bagi/hamming',
  generator: 'hamming',
  input: '1011 6',
  requires: ['eslik-checksum'],
  related: ['crc', 'akis-hata-kontrolu'],
});
