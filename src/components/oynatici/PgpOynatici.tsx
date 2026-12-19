import { pgpDef } from '@/lib/pgp.ts';
import { pgpLabTexts } from '@/i18n/pgp-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// PGP ve S/MIME konusunun oynatıcısı: koruma ve saldırgan kolları.
export default function PgpOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={pgpDef} texts={pgpLabTexts} kind="pgp" />;
}
