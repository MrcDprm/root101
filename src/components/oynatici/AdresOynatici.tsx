import { adresDef } from '@/lib/adres.ts';
import { adresLabTexts } from '@/i18n/adres-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// Mantıksal ve fiziksel adres konusunun oynatıcısı: çalışan süreç ve sınır denetimi kolları.
export default function AdresOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={adresDef} texts={adresLabTexts} kind="adres" />;
}
