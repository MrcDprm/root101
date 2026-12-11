import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/sizma.ts';

// Aynı şirkete önce zafiyet taraması, sonra kara, gri ve beyaz kutu sızma testi yapılır; 32 saatte neyin bulunup
// kanıtlandığı karşılaştırılır. Adımlar src/lib/sizma.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'sizma',
  course: 'sizma',
  slug: 'sizma-testi-nedir',
  textPath: 'sizma/21-sizma-testi-kesif/sizma-testi-nedir',
  requires: ['tehdit-zafiyet-risk', 'web-zafiyetleri'],
  related: ['kapsam-izin', 'metodolojiler', 'zafiyet-tarama', 'cve-cvss', 'erisim-kontrol-modelleri'],
  timeline,
});
