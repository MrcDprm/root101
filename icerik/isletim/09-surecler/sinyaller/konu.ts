import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/sinyaller.ts';

// Dosya kopyalayan bir sürece SIGINT, SIGTERM ve SIGKILL gönderilir; süreç varsayılan eylemi, bir işleyiciyi ya da
// yok saymayı seçer. Adımlar src/lib/sinyaller.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'sinyaller',
  course: 'isletim',
  slug: 'sinyaller',
  textPath: 'isletim/09-surecler/sinyaller',
  requires: ['surec', 'kesmeler'],
  related: ['fork-exec', 'surecler-arasi-iletisim', 'cekirdek-kullanici-kipi', 'sistem-cagrilari'],
  timeline,
});
