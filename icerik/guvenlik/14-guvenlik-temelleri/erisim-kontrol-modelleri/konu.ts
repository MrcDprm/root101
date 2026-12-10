import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/erisim.ts';

// Aynı maaş tablosu ve aynı üç kişi dört modelle: DAC, MAC, RBAC ve ABAC. Adımlar src/lib/erisim.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'erisim',
  course: 'guvenlik',
  slug: 'erisim-kontrol-modelleri',
  textPath: 'guvenlik/14-guvenlik-temelleri/erisim-kontrol-modelleri',
  requires: ['kimlik-dogrulama'],
  related: ['dosya-izinleri', 'kullanicilar-ayricaliklar', 'yetki-yukseltme', 'guvenlik-standartlari'],
  timeline,
});
