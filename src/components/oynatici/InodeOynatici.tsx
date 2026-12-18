import { inodeDef } from '@/lib/inode.ts';
import { inodeLabTexts } from '@/i18n/inode-deney.ts';
import DosyaOynatici, { type DosyaPlayerProps } from './DosyaOynatici.tsx';

// inode ve bağlantılar konusunun oynatıcısı: bağlantı türü ve sonra olan kolları.
export default function InodeOynatici(props: DosyaPlayerProps) {
  return <DosyaOynatici {...props} def={inodeDef} texts={inodeLabTexts} kind="inode" />;
}
