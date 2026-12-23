import { parolaSaldiriDef } from '@/lib/parolasaldiri.ts';
import { parolaSaldiriLabTexts } from '@/i18n/parolasaldiri-deney.ts';
import SomuruOynatici, { type SomuruPlayerProps } from './SomuruOynatici.tsx';

// Parola saldırıları konusunun oynatıcısı: saldırı ve giriş sayfasının savunması kolları.
export default function ParolaSaldiriOynatici(props: SomuruPlayerProps) {
  return <SomuruOynatici {...props} def={parolaSaldiriDef} texts={parolaSaldiriLabTexts} kind="parolasaldiri" />;
}
