import { hmacDef } from '@/lib/hmac.ts';
import { hmacLabTexts } from '@/i18n/hmac-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// MAC ve HMAC konusunun oynatıcısı: etiket ve saldırgan kolları.
export default function HmacOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={hmacDef} texts={hmacLabTexts} kind="hmac" />;
}
