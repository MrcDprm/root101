import { ayricalikDef } from '@/lib/ayricalik.ts';
import { ayricalikLabTexts } from '@/i18n/ayricalik-deney.ts';
import DosyaOynatici, { type DosyaPlayerProps } from './DosyaOynatici.tsx';

// Kullanıcılar ve ayrıcalıklar konusunun oynatıcısı: setuid biti ve programın sahibi kolları.
export default function AyricalikOynatici(props: DosyaPlayerProps) {
  return <DosyaOynatici {...props} def={ayricalikDef} texts={ayricalikLabTexts} kind="ayricalik" />;
}
