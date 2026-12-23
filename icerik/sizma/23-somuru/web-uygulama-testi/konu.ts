import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/webtest.ts';

// Web uygulama testinde yetki denetimi; değiştirilen yer ve denetimin yeri değişir. Adımlar src/lib/webtest.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'webtest',
  course: 'sizma',
  slug: 'web-uygulama-testi',
  textPath: 'sizma/23-somuru/web-uygulama-testi',
  requires: ['web-zafiyetleri', 'somuru-kavramlari'],
  related: ['erisim-kontrol-modelleri', 'http', 'bulgu-yazimi'],
  timeline,
});
