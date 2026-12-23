import { raporDef } from '@/lib/rapor.ts';
import { raporLabTexts } from '@/i18n/rapor-deney.ts';
import RaporlamaOynatici, { type RaporlamaPlayerProps } from './RaporlamaOynatici.tsx';

// Rapor yapısı konusunun oynatıcısı: okuyan ve raporun düzeni kolları.
export default function RaporOynatici(props: RaporlamaPlayerProps) {
  return <RaporlamaOynatici {...props} def={raporDef} texts={raporLabTexts} kind="rapor" />;
}
