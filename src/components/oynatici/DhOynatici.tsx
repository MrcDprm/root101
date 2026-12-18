import { dhDef } from '@/lib/dh.ts';
import { dhLabTexts } from '@/i18n/dh-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Diffie-Hellman konusunun oynatıcısı: saldırgan ve doğrulama kolları.
export default function DhOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={dhDef} texts={dhLabTexts} kind="dh" />;
}
