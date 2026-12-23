import { tasmaDef } from '@/lib/tasma.ts';
import { tasmaLabTexts } from '@/i18n/tasma-deney.ts';
import SaldiriOynatici, { type SaldiriPlayerProps } from './SaldiriOynatici.tsx';

// Tampon taşması konusunun oynatıcısı: koruma ve girdinin boyu kolları.
export default function TasmaOynatici(props: SaldiriPlayerProps) {
  return <SaldiriOynatici {...props} def={tasmaDef} texts={tasmaLabTexts} kind="tasma" />;
}
