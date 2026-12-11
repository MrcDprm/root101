import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/mimari.ts';

// Aynı dosya okuma isteği önce monolitik çekirdekte, sonra mikroçekirdekte izlenir; sonra iki mimaride de disk sürücüsü
// çöker. Adımlar src/lib/mimari.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'mimari',
  course: 'isletim',
  slug: 'cekirdek-mimarileri',
  textPath: 'isletim/08-isletim-sistemine-giris/cekirdek-mimarileri',
  requires: ['cekirdek-kullanici-kipi', 'sistem-cagrilari'],
  related: ['onyukleme', 'surecler-arasi-iletisim', 'baglam-degistirme', 'surec', 'isletim-sistemi-nedir'],
  timeline,
});
