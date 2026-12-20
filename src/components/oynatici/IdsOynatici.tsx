import { idsDef } from '@/lib/ids.ts';
import { idsLabTexts } from '@/i18n/ids-deney.ts';
import AgGuvenligiOynatici, { type AgGuvenligiPlayerProps } from './AgGuvenligiOynatici.tsx';

// IDS ve IPS konusunun oynatıcısı: sistemin kipi ve saldırının yazılışı kolları.
export default function IdsOynatici(props: AgGuvenligiPlayerProps) {
  return <AgGuvenligiOynatici {...props} def={idsDef} texts={idsLabTexts} kind="ids" />;
}
