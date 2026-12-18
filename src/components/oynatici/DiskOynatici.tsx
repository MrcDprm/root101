import { diskDef } from '@/lib/disk.ts';
import { diskLabTexts } from '@/i18n/disk-deney.ts';
import DosyaOynatici, { type DosyaPlayerProps } from './DosyaOynatici.tsx';

// Disk planlama konusunun oynatıcısı: algoritma ve başlangıç yönü kolları.
export default function DiskOynatici(props: DosyaPlayerProps) {
  return <DosyaOynatici {...props} def={diskDef} texts={diskLabTexts} kind="disk" />;
}
