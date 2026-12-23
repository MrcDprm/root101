import { bulguDef } from '@/lib/bulgu.ts';
import { bulguLabTexts } from '@/i18n/bulgu-deney.ts';
import RaporlamaOynatici, { type RaporlamaPlayerProps } from './RaporlamaOynatici.tsx';

// Bulgu yazımı konusunun oynatıcısı: yazım biçimi ve okuyan kolları.
export default function BulguOynatici(props: RaporlamaPlayerProps) {
  return <RaporlamaOynatici {...props} def={bulguDef} texts={bulguLabTexts} kind="bulgu" />;
}
