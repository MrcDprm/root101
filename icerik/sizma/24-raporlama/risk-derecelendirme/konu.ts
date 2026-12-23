import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/derece.ts';

// Risk derecelendirme; sunucunun yeri ve faturalardaki veri değişir. Adımlar src/lib/derece.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'derece',
  course: 'sizma',
  slug: 'risk-derecelendirme',
  textPath: 'sizma/24-raporlama/risk-derecelendirme',
  requires: ['cve-cvss', 'bulgu-yazimi'],
  related: ['tehdit-zafiyet-risk', 'rapor-yapisi'],
  timeline,
});
