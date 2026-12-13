import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/servissurum.ts';

// Açık portlardaki servisi ve sürümü port tablosu, karşılama satırı ve sondalarla bulmak; sürümü gizleyen ayar
// sonucu nasıl değiştirir. Adımlar src/lib/servissurum.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'servissurum',
  course: 'sizma',
  slug: 'servis-surum-tespiti',
  textPath: 'sizma/22-tarama-zafiyet/servis-surum-tespiti',
  requires: ['port-tarama', 'http'],
  related: ['isletim-sistemi-tespiti', 'zafiyet-tarama', 'cve-cvss', 'ssh', 'port-cogullama'],
  timeline,
});
