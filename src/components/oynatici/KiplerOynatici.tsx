import { kiplerDef } from '@/lib/kipler.ts';
import { kiplerLabTexts } from '@/i18n/kipler-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Çalışma kipleri konusunun oynatıcısı: kip ve saldırı kolları.
export default function KiplerOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={kiplerDef} texts={kiplerLabTexts} kind="kipler" />;
}
