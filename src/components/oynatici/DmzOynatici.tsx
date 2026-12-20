import { dmzDef } from '@/lib/dmz.ts';
import { dmzLabTexts } from '@/i18n/dmz-deney.ts';
import AgGuvenligiOynatici, { type AgGuvenligiPlayerProps } from './AgGuvenligiOynatici.tsx';

// DMZ ve ağ bölümleme konusunun oynatıcısı: ağın yapısı ve iç duvarın kuralı kolları.
export default function DmzOynatici(props: AgGuvenligiPlayerProps) {
  return <AgGuvenligiOynatici {...props} def={dmzDef} texts={dmzLabTexts} kind="dmz" />;
}
