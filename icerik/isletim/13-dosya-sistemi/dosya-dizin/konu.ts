import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dizin.ts';

// Üç yol, üç çalışma dizininden çözülür: mutlak, göreli ve .. ile başlayan. Adımlar src/lib/dizin.ts'teki benzetimden
// gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dizin',
  course: 'isletim',
  slug: 'dosya-dizin',
  textPath: 'isletim/13-dosya-sistemi/dosya-dizin',
  requires: ['sistem-cagrilari'],
  related: ['inode', 'dosya-izinleri'],
  timeline,
});
