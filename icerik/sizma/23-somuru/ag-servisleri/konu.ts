import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/servissaldiri.ts';

// İç ağda unutulmuş servisler; servis ve ayarı değişir. Adımlar src/lib/servissaldiri.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'servissaldiri',
  course: 'sizma',
  slug: 'ag-servisleri',
  textPath: 'sizma/23-somuru/ag-servisleri',
  requires: ['servis-surum-tespiti', 'somuru-kavramlari'],
  related: ['dmz', 'yanal-hareket'],
  timeline,
});
