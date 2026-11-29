import { defineTopic } from '@/lib/konu.ts';

// Bölme adımları elle yazılmaz: src/lib/hesap/crc.ts veriyi ve üreteci alıp XOR'larla böler.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'crc',
  textPath: 'ag/04-veri-bagi/crc',
  generator: 'crc',
  input: '101110 1001',
  requires: ['eslik-checksum'],
  related: ['hamming', 'mac-ethernet', 'akis-hata-kontrolu'],
});
