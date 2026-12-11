import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/onyukleme.ts';

// Güç düğmesinden giriş ekranına altı aşama tek tek oynar; sonra değiştirilmiş bir önyükleyici önce Güvenli Önyükleme
// açıkken, sonra kapalıyken denenir. Adımlar src/lib/onyukleme.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'onyukleme',
  course: 'isletim',
  slug: 'onyukleme',
  textPath: 'isletim/08-isletim-sistemine-giris/onyukleme',
  requires: ['cekirdek-kullanici-kipi', 'cekirdek-mimarileri'],
  related: ['surec', 'fork-exec', 'dijital-imza', 'zararli-yazilim', 'isletim-sistemi-nedir'],
  timeline,
});
