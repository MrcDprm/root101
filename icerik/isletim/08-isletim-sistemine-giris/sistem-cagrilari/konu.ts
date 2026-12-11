import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/cagri.ts';

// Program write ile terminale yazar; çağrı yazmaçlar, geçiş, tablo, denetim ve dönüş olarak adım adım işlenir. Sonra
// /etc/shadow önce sıradan kullanıcıyla, sonra root ile açılır. Adımlar src/lib/cagri.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'cagri',
  course: 'isletim',
  slug: 'sistem-cagrilari',
  textPath: 'isletim/08-isletim-sistemine-giris/sistem-cagrilari',
  requires: ['cekirdek-kullanici-kipi', 'kesmeler'],
  related: ['cekirdek-mimarileri', 'fork-exec', 'dosya-izinleri', 'kullanicilar-ayricaliklar', 'soket'],
  timeline,
});
