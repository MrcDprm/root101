import { arpZehirDef } from '@/lib/arpzehir.ts';
import { arpZehirLabTexts } from '@/i18n/arpzehir-deney.ts';
import AgGuvenligiOynatici, { type AgGuvenligiPlayerProps } from './AgGuvenligiOynatici.tsx';

// ARP zehirleme konusunun oynatıcısı: anahtardaki koruma ve trafiğin türü kolları.
export default function ArpZehirOynatici(props: AgGuvenligiPlayerProps) {
  return <AgGuvenligiOynatici {...props} def={arpZehirDef} texts={arpZehirLabTexts} kind="arpzehir" />;
}
