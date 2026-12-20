import { wpaDef } from '@/lib/wpa.ts';
import { wpaLabTexts } from '@/i18n/wpa-deney.ts';
import AgGuvenligiOynatici, { type AgGuvenligiPlayerProps } from './AgGuvenligiOynatici.tsx';

// Kablosuz güvenlik konusunun oynatıcısı: protokol ve parola kolları.
export default function WpaOynatici(props: AgGuvenligiPlayerProps) {
  return <AgGuvenligiOynatici {...props} def={wpaDef} texts={wpaLabTexts} kind="wpa" />;
}
