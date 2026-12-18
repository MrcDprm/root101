import { yonetimDef } from '@/lib/yonetim.ts';
import { yonetimLabTexts } from '@/i18n/yonetim-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// Anahtar yönetimi konusunun oynatıcısı: oturum anahtarı ve yenileme kolları.
export default function YonetimOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={yonetimDef} texts={yonetimLabTexts} kind="yonetim" />;
}
