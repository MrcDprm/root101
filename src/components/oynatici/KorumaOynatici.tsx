import { korumaDef } from '@/lib/koruma.ts';
import { korumaLabTexts } from '@/i18n/koruma-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// Bellek koruması konusunun oynatıcısı: NX ve ASLR kolları.
export default function KorumaOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={korumaDef} texts={korumaLabTexts} kind="koruma" />;
}
