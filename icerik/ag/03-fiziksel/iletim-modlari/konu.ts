import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/iletimmod.ts';

// A ve B dörder çerçeve gönderir: tek yönlü hatta B gönderemez, yarım çift yönlü hatta taraflar sırayla gönderir ve yön
// değişirken hat boş kalır, aynı anda gönderirlerse çakışır, tam çift yönlü hatta iki yön aynı anda çalışır. Adımlar
// src/lib/iletimmod.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'iletimmod',
  course: 'ag',
  slug: 'iletim-modlari',
  textPath: 'ag/03-fiziksel/iletim-modlari',
  requires: ['iletim-ortamlari'],
  related: ['csma-cd', 'csma-ca', 'hub-switch', 'bant-genisligi'],
  timeline,
});
