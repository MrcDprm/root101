import { webZafiyetDef } from '@/lib/webzafiyet.ts';
import { webZafiyetLabTexts } from '@/i18n/webzafiyet-deney.ts';
import SaldiriOynatici, { type SaldiriPlayerProps } from './SaldiriOynatici.tsx';

// Web zafiyetleri konusunun oynatıcısı: saldırı ve sitenin savunması kolları.
export default function WebZafiyetOynatici(props: SaldiriPlayerProps) {
  return <SaldiriOynatici {...props} def={webZafiyetDef} texts={webZafiyetLabTexts} kind="webzafiyet" />;
}
