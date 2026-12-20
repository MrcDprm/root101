import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dos.ts';

// SYN seliyle hizmet engelleme; sunucunun savunması ve selin kaynağı değişir. Adımlar src/lib/dos.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dos',
  course: 'guvenlik',
  slug: 'hizmet-engelleme',
  textPath: 'guvenlik/19-ag-guvenligi/hizmet-engelleme',
  requires: ['tcp-baglanti'],
  related: ['durum-tutan-guvenlik-duvari', 'hmac'],
  timeline,
});
