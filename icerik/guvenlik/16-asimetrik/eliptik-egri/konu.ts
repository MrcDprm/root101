import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/egri.ts';

// y² = x³ + 2x + 2 mod 17 eğrisinde P noktasının katları tek tek ya da ikiye katlanıp eklenerek bulunur. Adımlar
// src/lib/egri.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'egri',
  course: 'guvenlik',
  slug: 'eliptik-egri',
  textPath: 'guvenlik/16-asimetrik/eliptik-egri',
  requires: ['diffie-hellman'],
  related: ['dijital-imza', 'tls'],
  timeline,
});
