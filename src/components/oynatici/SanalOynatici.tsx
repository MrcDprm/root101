import { sanalDef } from '@/lib/sanal.ts';
import { sanalLabTexts } from '@/i18n/sanal-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// Sanal bellek konusunun oynatıcısı: erişim dizisi ve disk türü kolları.
export default function SanalOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={sanalDef} texts={sanalLabTexts} kind="sanal" />;
}
