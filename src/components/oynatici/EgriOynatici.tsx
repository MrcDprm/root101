import { egriDef } from '@/lib/egri.ts';
import { egriLabTexts } from '@/i18n/egri-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Eliptik eğri konusunun oynatıcısı: yöntem ve gizli k kolları.
export default function EgriOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={egriDef} texts={egriLabTexts} kind="egri" />;
}
