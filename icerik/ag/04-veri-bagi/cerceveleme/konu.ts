import { defineTopic } from '@/lib/konu.ts';

// Adımlar elle yazılmaz: src/lib/hesap/bitdolgu.ts veriye bit doldurma uygular ve çerçeveyi bayraklarla kurar.
// Örnek veri Tanenbaum ve Wetherall'ın bit doldurma örneğidir.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'cerceveleme',
  textPath: 'ag/04-veri-bagi/cerceveleme',
  generator: 'bitdolgu',
  input: '011011111111111111110010',
  requires: ['kapsulleme', 'hat-kodlama'],
  related: ['mac-ethernet', 'eslik-checksum', 'akis-hata-kontrolu'],
});
