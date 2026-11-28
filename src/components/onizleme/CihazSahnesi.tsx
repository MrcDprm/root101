import { Scene } from '@root101/cizim';
import { onizlemeSahnesi } from './sahne.ts';

export default function CihazSahnesi() {
  return (
    <Scene
      spec={onizlemeSahnesi}
      title="Masada switch, iki dizüstü bilgisayar, router ve sunucu; switch, A'nın ARP isteğini diğer portlara kopyalıyor"
    />
  );
}
