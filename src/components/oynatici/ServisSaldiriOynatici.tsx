import { servisSaldiriDef } from '@/lib/servissaldiri.ts';
import { servisSaldiriLabTexts } from '@/i18n/servissaldiri-deney.ts';
import SomuruOynatici, { type SomuruPlayerProps } from './SomuruOynatici.tsx';

// Ağ servislerine saldırılar konusunun oynatıcısı: servis ve ayarı kolları.
export default function ServisSaldiriOynatici(props: SomuruPlayerProps) {
  return <SomuruOynatici {...props} def={servisSaldiriDef} texts={servisSaldiriLabTexts} kind="servissaldiri" />;
}
