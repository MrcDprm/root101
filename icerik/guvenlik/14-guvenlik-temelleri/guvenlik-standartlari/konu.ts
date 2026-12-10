import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/standart.ts';

// Bir şirket bilgi güvenliği yönetim sistemini ISO/IEC 27001'e göre PUKÖ döngüsüyle işletir. Bir olay eksik kontrolü
// gösterir, Önlem al adımı onu ekler. Adımlar src/lib/standart.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'standart',
  course: 'guvenlik',
  slug: 'guvenlik-standartlari',
  textPath: 'guvenlik/14-guvenlik-temelleri/guvenlik-standartlari',
  requires: ['tehdit-zafiyet-risk'],
  related: ['erisim-kontrol-modelleri', 'olay-mudahalesi', 'fidye-yazilimi', 'sosyal-muhendislik', 'risk-derecelendirme'],
  timeline,
});
