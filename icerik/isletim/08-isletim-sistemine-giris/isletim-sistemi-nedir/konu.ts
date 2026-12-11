import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/isletim.ts';

// Üç uygulama donanıma işletim sistemi üzerinden ulaşır. Önce soyutlama, sonra paylaşım ve koruma, en son işletim sistemi
// olmasaydı ne olurdu. Adımlar src/lib/isletim.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'isletim',
  course: 'isletim',
  slug: 'isletim-sistemi-nedir',
  textPath: 'isletim/08-isletim-sistemine-giris/isletim-sistemi-nedir',
  related: ['cekirdek-kullanici-kipi', 'sistem-cagrilari', 'surec', 'bellek-korumasi', 'round-robin'],
  timeline,
});
