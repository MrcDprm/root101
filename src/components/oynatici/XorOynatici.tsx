import { xorDef } from '@/lib/xor.ts';
import { xorLabTexts } from '@/i18n/xor-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// XOR ve tek kullanımlık şerit konusunun oynatıcısı: anahtar ve kullanım kolları.
export default function XorOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={xorDef} texts={xorLabTexts} kind="xor" />;
}
