import { izinDef } from '@/lib/izin.ts';
import { izinLabTexts } from '@/i18n/izin-deney.ts';
import DosyaOynatici, { type DosyaPlayerProps } from './DosyaOynatici.tsx';

// Dosya izinleri konusunun oynatıcısı: kullanıcı ve mod kolları.
export default function IzinOynatici(props: DosyaPlayerProps) {
  return <DosyaOynatici {...props} def={izinDef} texts={izinLabTexts} kind="izin" />;
}
