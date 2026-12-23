import { ortaAdamDef } from '@/lib/ortaadam.ts';
import { ortaAdamLabTexts } from '@/i18n/ortaadam-deney.ts';
import SomuruOynatici, { type SomuruPlayerProps } from './SomuruOynatici.tsx';

// Ortadaki adam konusunun oynatıcısı: uygulamanın bağlantısı ve arada sunulan sertifika kolları.
export default function OrtaAdamOynatici(props: SomuruPlayerProps) {
  return <SomuruOynatici {...props} def={ortaAdamDef} texts={ortaAdamLabTexts} kind="ortaadam" />;
}
