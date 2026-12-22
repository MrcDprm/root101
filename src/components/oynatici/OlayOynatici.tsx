import { olayDef } from '@/lib/olay.ts';
import { olayLabTexts } from '@/i18n/olay-deney.ts';
import SaldiriOynatici, { type SaldiriPlayerProps } from './SaldiriOynatici.tsx';

// Olay müdahalesi konusunun oynatıcısı: ilk hamle ve kayıtların yeri kolları.
export default function OlayOynatici(props: SaldiriPlayerProps) {
  return <SaldiriOynatici {...props} def={olayDef} texts={olayLabTexts} kind="olay" />;
}
