import { rrDef } from '@/lib/rr.ts';
import { rrLabTexts } from '@/i18n/rr-deney.ts';
import PlanOynatici, { type PlanPlayerProps } from './PlanOynatici.tsx';

// Round robin konusunun oynatıcısı: dilim uzunluğu ve bağlam değiştirmenin bedeli kolları.
export default function RrOynatici(props: PlanPlayerProps) {
  return <PlanOynatici {...props} def={rrDef} texts={rrLabTexts} kind="rr" />;
}
