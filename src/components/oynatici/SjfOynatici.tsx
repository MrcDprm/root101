import { sjfDef } from '@/lib/sjf.ts';
import { sjfLabTexts } from '@/i18n/sjf-deney.ts';
import PlanOynatici, { type PlanPlayerProps } from './PlanOynatici.tsx';

// FCFS ve SJF konusunun oynatıcısı: yöntem ve işlerin geliş biçimi kolları.
export default function SjfOynatici(props: PlanPlayerProps) {
  return <PlanOynatici {...props} def={sjfDef} texts={sjfLabTexts} kind="sjf" />;
}
