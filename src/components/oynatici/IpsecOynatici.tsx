import { ipsecDef } from '@/lib/ipsec.ts';
import { ipsecLabTexts } from '@/i18n/ipsec-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// VPN ve IPsec konusunun oynatıcısı: protokol ve kip kolları.
export default function IpsecOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={ipsecDef} texts={ipsecLabTexts} kind="ipsec" />;
}
