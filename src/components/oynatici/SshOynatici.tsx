import { sshDef } from '@/lib/ssh.ts';
import { sshLabTexts } from '@/i18n/ssh-deney.ts';
import KriptoOynatici, { type KriptoPlayerProps } from './KriptoOynatici.tsx';

// SSH konusunun oynatıcısı: known_hosts kaydı ve giriş yolu kolları.
export default function SshOynatici(props: KriptoPlayerProps) {
  return <KriptoOynatici {...props} def={sshDef} texts={sshLabTexts} kind="ssh" />;
}
