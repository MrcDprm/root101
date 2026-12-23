import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/bulgu.ts';

// Bulgu yazımı; yazım biçimi ve okuyan değişir. Adımlar src/lib/bulgu.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'bulgu',
  course: 'sizma',
  slug: 'bulgu-yazimi',
  textPath: 'sizma/24-raporlama/bulgu-yazimi',
  requires: ['web-uygulama-testi', 'zafiyet-tarama'],
  related: ['cve-cvss', 'rapor-yapisi'],
  timeline,
});
