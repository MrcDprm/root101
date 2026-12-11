import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kip.ts';

// Bir uygulama önce sıradan bir komut, sonra ayrıcalıklı bir komut ve çekirdek belleğine erişim dener; en son sistem
// çağrısıyla çekirdeğe meşru yoldan geçer. Adımlar src/lib/kip.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kip',
  course: 'isletim',
  slug: 'cekirdek-kullanici-kipi',
  textPath: 'isletim/08-isletim-sistemine-giris/cekirdek-kullanici-kipi',
  requires: ['isletim-sistemi-nedir'],
  related: ['sistem-cagrilari', 'kesmeler', 'bellek-korumasi', 'yetki-yukseltme', 'sinyaller'],
  timeline,
});
