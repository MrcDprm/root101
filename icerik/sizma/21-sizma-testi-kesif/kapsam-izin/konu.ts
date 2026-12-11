import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kapsam.ts';

// Test edenin her isteği kapsam belgesine karşı dört soruyla denetlenir: izin, hedef, eylem ve saat. Adımlar
// src/lib/kapsam.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kapsam',
  course: 'sizma',
  slug: 'kapsam-izin',
  textPath: 'sizma/21-sizma-testi-kesif/kapsam-izin',
  requires: ['sizma-testi-nedir'],
  related: ['metodolojiler', 'port-tarama', 'parola-saldirilari', 'hizmet-engelleme', 'rapor-yapisi'],
  timeline,
});
