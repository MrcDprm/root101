import { encapsulation, type EncapParams } from './kapsulleme.ts';
import { osi, type OsiParams } from './osi.ts';
import type { StackRun } from './yigin.ts';

// Yığın konularının deneyleri. Kişi bir katmanın ya da bloğun kartında protokolü değiştirir, konu seçilen protokollerle
// yeniden üretilir. Kapsüllemede uygulama ve taşıma birlikte, OSI'de sunum katmanındaki TLS değişir; ikisinde de IP sürümü.
export type StackLab = { readonly model: 'kapsulleme'; readonly params: EncapParams } | { readonly model: 'osi'; readonly params: OsiParams };

// Karttaki düğmenin ve ipucunun yazısı: dil dosyasındaki anahtarlar.
export type LeverLabel = 'encapToDns' | 'encapToHttp' | 'encapToIpv6' | 'encapToIpv4' | 'osiToHttp' | 'osiToHttps';
export type LabHint = 'stackLabHint' | 'osiLabHint';

export interface Lever {
  readonly label: LeverLabel;
  readonly next: StackLab;
}

export const runStackLab = (lab: StackLab): StackRun => (lab.model === 'osi' ? osi(lab.params) : encapsulation(lab.params));

export function sameLab(a: StackLab, b: StackLab): boolean {
  if (a.model === 'osi' && b.model === 'osi') return a.params.tls === b.params.tls && a.params.ip === b.params.ip;
  if (a.model === 'kapsulleme' && b.model === 'kapsulleme') return a.params.app === b.params.app && a.params.ip === b.params.ip;
  return false;
}

// Seçilen katmanda değiştirilebilen protokol ve düğmeye basınca gelecek deney; o katmanda değişen bir şey yoksa null.
export function stackLever(lab: StackLab, layer: string | undefined): Lever | null {
  const ip = lab.params.ip === 4 ? 6 : 4;
  const label = ip === 6 ? 'encapToIpv6' : 'encapToIpv4';
  if (lab.model === 'osi') {
    if (layer === 'ag') return { label, next: { model: 'osi', params: { ...lab.params, ip } } };
    if (layer === 'sunum') return { label: lab.params.tls ? 'osiToHttp' : 'osiToHttps', next: { model: 'osi', params: { ...lab.params, tls: !lab.params.tls } } };
    return null;
  }
  if (layer === 'ag') return { label, next: { model: 'kapsulleme', params: { ...lab.params, ip } } };
  if (layer === 'uygulama' || layer === 'tasima') {
    const app = lab.params.app === 'http' ? 'dns' : 'http';
    return { label: app === 'dns' ? 'encapToDns' : 'encapToHttp', next: { model: 'kapsulleme', params: { ...lab.params, app } } };
  }
  return null;
}

export const labHint = (lab: StackLab): LabHint => (lab.model === 'osi' ? 'osiLabHint' : 'stackLabHint');

// Bir deneyin bütün birleşimleri; testler her birini denetler.
export function labVariants(lab: StackLab): StackLab[] {
  const ips = [4, 6] as const;
  if (lab.model === 'osi') return [true, false].flatMap((tls) => ips.map((ip): StackLab => ({ model: 'osi', params: { tls, ip } })));
  return (['http', 'dns'] as const).flatMap((app) => ips.map((ip): StackLab => ({ model: 'kapsulleme', params: { app, ip } })));
}

export const labName = (lab: StackLab): string =>
  lab.model === 'osi' ? `${lab.params.tls ? 'HTTPS' : 'HTTP'} IPv${lab.params.ip}` : `${lab.params.app} IPv${lab.params.ip}`;
