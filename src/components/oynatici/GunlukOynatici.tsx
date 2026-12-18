import { gunlukDef } from '@/lib/gunluk.ts';
import { gunlukLabTexts } from '@/i18n/gunluk-deney.ts';
import DosyaOynatici, { type DosyaPlayerProps } from './DosyaOynatici.tsx';

// Günlüklü dosya sistemi konusunun oynatıcısı: günlük türü ve çökme anı kolları.
export default function GunlukOynatici(props: DosyaPlayerProps) {
  return <DosyaOynatici {...props} def={gunlukDef} texts={gunlukLabTexts} kind="gunluk" />;
}
