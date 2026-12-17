import { kuyrukDef } from '@/lib/kuyruk.ts';
import { kuyrukLabTexts } from '@/i18n/kuyruk-deney.ts';
import PlanOynatici, { type PlanPlayerProps } from './PlanOynatici.tsx';

// Çok düzeyli kuyruk konusunun oynatıcısı: kuyruk yapısı ve kısa işlerin geliş sıklığı kolları.
export default function KuyrukOynatici(props: PlanPlayerProps) {
  return <PlanOynatici {...props} def={kuyrukDef} texts={kuyrukLabTexts} kind="kuyruk" />;
}
