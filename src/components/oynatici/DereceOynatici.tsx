import { dereceDef } from '@/lib/derece.ts';
import { dereceLabTexts } from '@/i18n/derece-deney.ts';
import RaporlamaOynatici, { type RaporlamaPlayerProps } from './RaporlamaOynatici.tsx';

// Risk derecelendirme konusunun oynatıcısı: sunucunun yeri ve faturalardaki veri kolları.
export default function DereceOynatici(props: RaporlamaPlayerProps) {
  return <RaporlamaOynatici {...props} def={dereceDef} texts={dereceLabTexts} kind="derece" />;
}
