import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/ayricalik.ts';

// ali bir yedekleme programını setuid biti kapalı ve açıkken, sahibi root ya da ayse iken çalıştırır. Adımlar
// src/lib/ayricalik.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'ayricalik',
  course: 'isletim',
  slug: 'kullanicilar-ayricaliklar',
  textPath: 'isletim/13-dosya-sistemi/kullanicilar-ayricaliklar',
  requires: ['dosya-izinleri'],
  related: ['cekirdek-kullanici-kipi', 'kimlik-dogrulama'],
  timeline,
});
