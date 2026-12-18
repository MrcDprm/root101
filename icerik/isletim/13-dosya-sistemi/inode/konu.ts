import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/inode.ts';

// Sert ve sembolik bağlantı kurulur, asıl ad taşınır ya da silinir, sonra bağlantı okunur. Adımlar src/lib/inode.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'inode',
  course: 'isletim',
  slug: 'inode',
  textPath: 'isletim/13-dosya-sistemi/inode',
  requires: ['dosya-dizin'],
  related: ['dosya-izinleri', 'gunluklu-dosya-sistemi'],
  timeline,
});
