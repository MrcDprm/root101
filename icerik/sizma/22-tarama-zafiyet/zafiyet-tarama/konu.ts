import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/zafiyettarama.ts';

// Kimliksiz ve kimlikli zafiyet taramasını yamalı ve eski sunucuda karşılaştırmak; yanlış alarm, kaçan zafiyet ve
// güvenli kontrollerin servisi koruması. Adımlar src/lib/zafiyettarama.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'zafiyettarama',
  course: 'sizma',
  slug: 'zafiyet-tarama',
  textPath: 'sizma/22-tarama-zafiyet/zafiyet-tarama',
  requires: ['servis-surum-tespiti', 'tehdit-zafiyet-risk'],
  related: ['cve-cvss', 'kapsam-izin', 'hizmet-engelleme', 'yetki-yukseltme', 'bulgu-yazimi'],
  timeline,
});
