import { hashDef } from '@/lib/hash.ts';
import { hashLabTexts } from '@/i18n/hash-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Hash fonksiyonları konusunun oynatıcısı: fonksiyon ve değişiklik kolları.
export default function HashOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={hashDef} texts={hashLabTexts} kind="hash" />;
}
