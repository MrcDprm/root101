import { klasikDef } from '@/lib/klasik.ts';
import { klasikLabTexts } from '@/i18n/klasik-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Klasik şifreler konusunun oynatıcısı: anahtar ve metin kolları.
export default function KlasikOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={klasikDef} texts={klasikLabTexts} kind="klasik" />;
}
