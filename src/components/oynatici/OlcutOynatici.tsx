import { olcutDef } from '@/lib/olcut.ts';
import { olcutLabTexts } from '@/i18n/olcut-deney.ts';
import PlanOynatici, { type PlanPlayerProps } from './PlanOynatici.tsx';

// Planlama ölçütleri konusunun oynatıcısı: yöntem ve bağlam değiştirmenin bedeli kolları.
export default function OlcutOynatici(props: PlanPlayerProps) {
  return <PlanOynatici {...props} def={olcutDef} texts={olcutLabTexts} kind="olcut" />;
}
