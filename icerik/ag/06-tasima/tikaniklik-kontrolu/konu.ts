import { defineTopic } from '@/lib/konu.ts';
import { formatCongestionInput } from '@/lib/hesap/tikaniklik.ts';

// Grafik elle çizilmez: src/lib/hesap/tikaniklik.ts başlangıç eşiğinden ve kayıp turlarından üretir.
// Örnek, Kurose ve Ross'un Reno örneği: ssthresh 8, 8. turda 3 yinelenen ACK; sonra 16. turda bir zaman aşımı.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'tikaniklik-kontrolu',
  textPath: 'ag/06-tasima/tikaniklik-kontrolu',
  generator: 'tikaniklik',
  input: formatCongestionInput({ threshold: 8, dupAck: 8, timeout: 16 }),
  requires: ['tcp-baglanti', 'guvenilir-iletim'],
  related: ['akis-kontrolu', 'guvenilir-iletim', 'udp'],
});
