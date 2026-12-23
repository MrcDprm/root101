import { fidyeDef } from '@/lib/fidye.ts';
import { fidyeLabTexts } from '@/i18n/fidye-deney.ts';
import SaldiriOynatici, { type SaldiriPlayerProps } from './SaldiriOynatici.tsx';

// Fidye yazılımı konusunun oynatıcısı: yedek ve saldırının türü kolları.
export default function FidyeOynatici(props: SaldiriPlayerProps) {
  return <SaldiriOynatici {...props} def={fidyeDef} texts={fidyeLabTexts} kind="fidye" />;
}
