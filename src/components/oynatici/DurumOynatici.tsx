import { durumDef } from '@/lib/durum.ts';
import { durumLabTexts } from '@/i18n/durum-deney.ts';
import AgGuvenligiOynatici, { type AgGuvenligiPlayerProps } from './AgGuvenligiOynatici.tsx';

// Durum tutan güvenlik duvarı konusunun oynatıcısı: duvarın türü ve saldırganın paketi kolları.
export default function DurumOynatici(props: AgGuvenligiPlayerProps) {
  return <AgGuvenligiOynatici {...props} def={durumDef} texts={durumLabTexts} kind="durum" />;
}
