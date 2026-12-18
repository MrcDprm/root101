import { akisDef } from '@/lib/akissifre.ts';
import { akisLabTexts } from '@/i18n/akissifre-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Akış şifreleri konusunun oynatıcısı: geri besleme ve başlangıç değeri kolları.
export default function AkisSifreOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={akisDef} texts={akisLabTexts} kind="akissifre" />;
}
