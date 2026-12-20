import { duvarDef } from '@/lib/duvar.ts';
import { duvarLabTexts } from '@/i18n/duvar-deney.ts';
import AgGuvenligiOynatici, { type AgGuvenligiPlayerProps } from './AgGuvenligiOynatici.tsx';

// Güvenlik duvarı konusunun oynatıcısı: kural sırası ve varsayılan eylem kolları.
export default function DuvarOynatici(props: AgGuvenligiPlayerProps) {
  return <AgGuvenligiOynatici {...props} def={duvarDef} texts={duvarLabTexts} kind="duvar" />;
}
