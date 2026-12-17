import { sayfalamaDef } from '@/lib/sayfalama.ts';
import { sayfalamaLabTexts } from '@/i18n/sayfalama-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// Sayfalama konusunun oynatıcısı: sayfa boyu ve adres gösterimi kolları.
export default function SayfalamaOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={sayfalamaDef} texts={sayfalamaLabTexts} kind="sayfalama" />;
}
