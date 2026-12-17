import { segmentDef } from '@/lib/segment.ts';
import { segmentLabTexts } from '@/i18n/segment-deney.ts';
import BellekOynatici, { type BellekPlayerProps } from './BellekOynatici.tsx';

// Segmentasyon konusunun oynatıcısı: çalışan süreç ve izin denetimi kolları.
export default function SegmentOynatici(props: BellekPlayerProps) {
  return <BellekOynatici {...props} def={segmentDef} texts={segmentLabTexts} kind="segment" />;
}
