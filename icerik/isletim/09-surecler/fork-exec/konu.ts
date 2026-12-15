import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/forkexec.ts';

// Kabuk ls komutunu fork, exec ve wait ile çalıştırır; adımlar fork, exec, bekleme, çıkış ve toplama olarak ilerler. Son
// iki adımda wait çağrılmadığında kalan zombi ve exec çağrılmadığında yazınca kopyalanan sayfa görünür. Adımlar
// src/lib/forkexec.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'forkexec',
  course: 'isletim',
  slug: 'fork-exec',
  textPath: 'isletim/09-surecler/fork-exec',
  requires: ['surec', 'sistem-cagrilari'],
  related: ['baglam-degistirme', 'sinyaller', 'sayfalama', 'sanal-bellek', 'onyukleme'],
  timeline,
});
