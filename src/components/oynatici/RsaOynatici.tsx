import { rsaDef } from '@/lib/rsa.ts';
import { rsaLabTexts } from '@/i18n/rsa-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// RSA konusunun oynatıcısı: anahtar boyu ve bakan kolları.
export default function RsaOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={rsaDef} texts={rsaLabTexts} kind="rsa" />;
}
