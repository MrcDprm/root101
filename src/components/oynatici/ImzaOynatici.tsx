import { imzaDef } from '@/lib/imza.ts';
import { imzaLabTexts } from '@/i18n/imza-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Dijital imza konusunun oynatıcısı: saldırı ve açık anahtar kolları.
export default function ImzaOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={imzaDef} texts={imzaLabTexts} kind="imza" />;
}
