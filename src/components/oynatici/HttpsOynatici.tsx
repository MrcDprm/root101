import { httpsDef } from '@/lib/https.ts';
import { httpsLabTexts } from '@/i18n/https-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// HTTPS konusunun oynatıcısı: HSTS kaydı ve saldırgan kolları.
export default function HttpsOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={httpsDef} texts={httpsLabTexts} kind="https" />;
}
