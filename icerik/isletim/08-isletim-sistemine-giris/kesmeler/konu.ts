import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kesme.ts';

// Önce yoklama gösterilir; sonra klavyenin kesmesi istek, kaydetme, tablo, işleyici ve dönüş olarak adım adım işlenir.
// En son zamanlayıcının kesmesi baştan sona oynar. Adımlar src/lib/kesme.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kesme',
  course: 'isletim',
  slug: 'kesmeler',
  textPath: 'isletim/08-isletim-sistemine-giris/kesmeler',
  requires: ['cekirdek-kullanici-kipi'],
  related: ['sistem-cagrilari', 'baglam-degistirme', 'round-robin', 'sinyaller', 'disk-planlama'],
  timeline,
});
