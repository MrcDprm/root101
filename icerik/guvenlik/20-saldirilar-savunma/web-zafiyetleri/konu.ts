import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/webzafiyet.ts';

// SQL injection ve XSS; saldırı ve sitenin savunması değişir. Adımlar src/lib/webzafiyet.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'webzafiyet',
  course: 'guvenlik',
  slug: 'web-zafiyetleri',
  textPath: 'guvenlik/20-saldirilar-savunma/web-zafiyetleri',
  requires: ['http', 'ids-ips'],
  related: ['https', 'cve-cvss'],
  timeline,
});
