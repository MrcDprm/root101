import { degistirmeDef } from '@/lib/degistirme.ts';
import { degistirmeLabTexts } from '@/i18n/degistirme-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// Sayfa değiştirme konusunun oynatıcısı: algoritma ve çerçeve sayısı kolları.
export default function DegistirmeOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={degistirmeDef} texts={degistirmeLabTexts} kind="degistirme" />;
}
