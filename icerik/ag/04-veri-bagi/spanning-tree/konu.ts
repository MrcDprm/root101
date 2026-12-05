import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/stp.ts';

// Dört switch kare biçiminde ve bir çapraz kabloyla bağlı, ağda döngü var. Adımlar elle yazılmaz: src/lib/stp.ts
// önce BPDU turlarını ve port rollerini, sonra A'nın yayınının ağaçtaki yolunu benzetir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'stp',
  course: 'ag',
  slug: 'spanning-tree',
  textPath: 'ag/04-veri-bagi/spanning-tree',
  requires: ['mac-tablosu'],
  related: ['vlan', 'hub-switch', 'link-state'],
  timeline,
});
