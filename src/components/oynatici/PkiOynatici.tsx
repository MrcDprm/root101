import { pkiDef } from '@/lib/pki.ts';
import { pkiLabTexts } from '@/i18n/pki-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Sertifikalar ve PKI konusunun oynatıcısı: sertifika ve kök deposu kolları.
export default function PkiOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={pkiDef} texts={pkiLabTexts} kind="pki" />;
}
