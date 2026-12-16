import { oncelikDef } from '@/lib/oncelik.ts';
import { oncelikLabTexts } from '@/i18n/oncelik-deney.ts';
import PlanOynatici, { type PlanPlayerProps } from './PlanOynatici.tsx';

// Öncelikli planlama konusunun oynatıcısı: kesme ve yaşlanma kolları.
export default function OncelikOynatici(props: PlanPlayerProps) {
  return <PlanOynatici {...props} def={oncelikDef} texts={oncelikLabTexts} kind="oncelik" />;
}
