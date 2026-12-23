import { somuruDef } from '@/lib/somuru.ts';
import { somuruLabTexts } from '@/i18n/somuru-deney.ts';
import SomuruOynatici, { type SomuruPlayerProps } from './SomuruOynatici.tsx';

// Sömürü kavramları konusunun oynatıcısı: hedefin önlemi ve yükün türü kolları.
export default function SomuruKavramOynatici(props: SomuruPlayerProps) {
  return <SomuruOynatici {...props} def={somuruDef} texts={somuruLabTexts} kind="somuru" />;
}
