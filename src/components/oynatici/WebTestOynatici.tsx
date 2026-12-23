import { webTestDef } from '@/lib/webtest.ts';
import { webTestLabTexts } from '@/i18n/webtest-deney.ts';
import SomuruOynatici, { type SomuruPlayerProps } from './SomuruOynatici.tsx';

// Web uygulama testi konusunun oynatıcısı: değiştirilen yer ve denetimin yeri kolları.
export default function WebTestOynatici(props: SomuruPlayerProps) {
  return <SomuruOynatici {...props} def={webTestDef} texts={webTestLabTexts} kind="webtest" />;
}
