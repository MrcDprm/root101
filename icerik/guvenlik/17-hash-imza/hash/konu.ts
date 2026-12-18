import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/hash.ts';

// 190 TL mesajı bir biti ya da rakamların yeri değişmiş haliyle karşılaştırılır; özet sağlama toplamı ya da SHA-256.
// Adımlar src/lib/hash.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'hash',
  course: 'guvenlik',
  slug: 'hash',
  textPath: 'guvenlik/17-hash-imza/hash',
  requires: ['xor-tek-kullanimlik'],
  related: ['parola-saklama', 'dijital-imza'],
  timeline,
});
