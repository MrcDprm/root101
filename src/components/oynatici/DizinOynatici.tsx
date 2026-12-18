import { dizinDef } from '@/lib/dizin.ts';
import { dizinLabTexts } from '@/i18n/dizin-deney.ts';
import DosyaOynatici, { type DosyaPlayerProps } from './DosyaOynatici.tsx';

// Dosya ve dizin konusunun oynatıcısı: yol ve çalışma dizini kolları.
export default function DizinOynatici(props: DosyaPlayerProps) {
  return <DosyaOynatici {...props} def={dizinDef} texts={dizinLabTexts} kind="dizin" />;
}
