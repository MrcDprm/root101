import { oltalamaDef } from '@/lib/oltalama.ts';
import { oltalamaLabTexts } from '@/i18n/oltalama-deney.ts';
import SaldiriOynatici, { type SaldiriPlayerProps } from './SaldiriOynatici.tsx';

// Sosyal mühendislik ve oltalama konusunun oynatıcısı: giriş yöntemi ve sahte site kolları.
export default function OltalamaOynatici(props: SaldiriPlayerProps) {
  return <SaldiriOynatici {...props} def={oltalamaDef} texts={oltalamaLabTexts} kind="oltalama" />;
}
