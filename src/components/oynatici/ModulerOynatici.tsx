import { modulerDef } from '@/lib/moduler.ts';
import { modulerLabTexts } from '@/i18n/moduler-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Modüler aritmetik konusunun oynatıcısı: modül ve taban kolları.
export default function ModulerOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={modulerDef} texts={modulerLabTexts} kind="moduler" />;
}
