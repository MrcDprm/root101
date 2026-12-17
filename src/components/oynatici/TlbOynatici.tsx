import { tlbDef } from '@/lib/tlb.ts';
import { tlbLabTexts } from '@/i18n/tlb-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// TLB konusunun oynatıcısı: erişim deseni ve TLB boyu kolları.
export default function TlbOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={tlbDef} texts={tlbLabTexts} kind="tlb" />;
}
