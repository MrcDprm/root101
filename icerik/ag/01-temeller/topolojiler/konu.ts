import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/topoloji.ts';

// Altı bilgisayar önce veri yolu, sonra yıldız, halka, çift halka ve tam örgü biçiminde bağlanır. Her biçimde A, D'ye bir
// mesaj gönderir; sonra bir kablo kesilir. Adımlar src/lib/topoloji.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'topoloji',
  course: 'ag',
  slug: 'topolojiler',
  textPath: 'ag/01-temeller/topolojiler',
  requires: ['ag-turleri'],
  related: ['mac-ethernet', 'csma-cd', 'hub-switch', 'spanning-tree'],
  timeline,
});
