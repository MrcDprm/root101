import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/rapor.ts';

// Rapor yapısı; okuyan ve raporun düzeni değişir. Adımlar src/lib/rapor.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'rapor',
  course: 'sizma',
  slug: 'rapor-yapisi',
  textPath: 'sizma/24-raporlama/rapor-yapisi',
  requires: ['bulgu-yazimi', 'risk-derecelendirme'],
  related: ['kapsam-izin', 'metodolojiler', 'olay-mudahalesi'],
  timeline,
});
