import { dogumDef } from '@/lib/dogum.ts';
import { dogumLabTexts } from '@/i18n/dogum-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Doğum günü saldırısı konusunun oynatıcısı: çıktı uzunluğu ve arama kolları.
export default function DogumOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={dogumDef} texts={dogumLabTexts} kind="dogum" />;
}
