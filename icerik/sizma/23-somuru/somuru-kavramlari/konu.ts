import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/somuru.ts';

// Zafiyet, sömürü kodu ve yük; hedefin önlemi ve yükün türü değişir. Adımlar src/lib/somuru.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'somuru',
  course: 'sizma',
  slug: 'somuru-kavramlari',
  textPath: 'sizma/23-somuru/somuru-kavramlari',
  requires: ['zafiyet-tarama', 'kapsam-izin'],
  related: ['guvenlik-duvari', 'tampon-tasmasi', 'cve-cvss'],
  timeline,
});
