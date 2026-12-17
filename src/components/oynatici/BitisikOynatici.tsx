import { bitisikDef } from '@/lib/bitisik.ts';
import { bitisikLabTexts } from '@/i18n/bitisik-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// Bitişik bellek konusunun oynatıcısı: yerleşim yöntemi ve sıkıştırma kolları.
export default function BitisikOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={bitisikDef} texts={bitisikLabTexts} kind="bitisik" />;
}
