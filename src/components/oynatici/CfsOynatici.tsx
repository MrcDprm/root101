import { cfsDef } from '@/lib/cfs.ts';
import { cfsLabTexts } from '@/i18n/cfs-deney.ts';
import PlanOynatici, { type PlanPlayerProps } from './PlanOynatici.tsx';

// Linux CFS konusunun oynatıcısı: B'nin nice değeri ve yeni gelen işin başlangıç vruntime'ı kolları.
export default function CfsOynatici(props: PlanPlayerProps) {
  return <PlanOynatici {...props} def={cfsDef} texts={cfsLabTexts} kind="cfs" />;
}
