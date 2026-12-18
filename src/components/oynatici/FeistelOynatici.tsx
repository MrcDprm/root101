import { feistelDef } from '@/lib/feistel.ts';
import { feistelLabTexts } from '@/i18n/feistel-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Blok şifreler konusunun oynatıcısı: yön ve tur sayısı kolları.
export default function FeistelOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={feistelDef} texts={feistelLabTexts} kind="feistel" />;
}
