import { dosDef } from '@/lib/dos.ts';
import { dosLabTexts } from '@/i18n/dos-deney.ts';
import AgGuvenligiOynatici, { type AgGuvenligiPlayerProps } from './AgGuvenligiOynatici.tsx';

// Hizmet engelleme konusunun oynatıcısı: sunucunun savunması ve selin kaynağı kolları.
export default function DosOynatici(props: AgGuvenligiPlayerProps) {
  return <AgGuvenligiOynatici {...props} def={dosDef} texts={dosLabTexts} kind="dos" />;
}
