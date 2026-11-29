import { defineTopic } from '@/lib/konu.ts';

// Adımlar elle yazılmaz: src/lib/hesap/checksum.ts yazılan metnin baytlarından eşlik bitini ve Internet checksum'ı hesaplar.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'eslik-checksum',
  textPath: 'ag/04-veri-bagi/eslik-checksum',
  generator: 'checksum',
  input: 'kablo',
  requires: ['cerceveleme'],
  related: ['crc', 'hamming', 'udp'],
});
