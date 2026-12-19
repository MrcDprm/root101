import { tlsDef } from '@/lib/tls.ts';
import { tlsLabTexts } from '@/i18n/tls-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// TLS el sıkışması konusunun oynatıcısı: sürüm ve bağlantı kolları.
export default function TlsOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={tlsDef} texts={tlsLabTexts} kind="tls" />;
}
