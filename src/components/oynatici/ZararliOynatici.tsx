import { zararliDef } from '@/lib/zararli.ts';
import { zararliLabTexts } from '@/i18n/zararli-deney.ts';
import SaldiriOynatici, { type SaldiriPlayerProps } from './SaldiriOynatici.tsx';

// Zararlı yazılım türleri konusunun oynatıcısı: zararlının türü ve ofisin önlemi kolları.
export default function ZararliOynatici(props: SaldiriPlayerProps) {
  return <SaldiriOynatici {...props} def={zararliDef} texts={zararliLabTexts} kind="zararli" />;
}
