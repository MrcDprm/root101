import { aesDef } from '@/lib/aes.ts';
import { aesLabTexts } from '@/i18n/aes-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// AES konusunun oynatıcısı: tur sayısı ve atlanan katman kolları.
export default function AesOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={aesDef} texts={aesLabTexts} kind="aes" />;
}
