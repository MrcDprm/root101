import encapsulation from './ag/02-katmanli-mimari/kapsulleme/konu.ts';
import lineCoding from './ag/03-fiziksel/hat-kodlama/konu.ts';
import arp from './ag/04-veri-bagi/arp/konu.ts';
import cidr from './ag/05-ag/cidr/konu.ts';
import dhcp from './ag/05-ag/dhcp/konu.ts';
import ipHeader from './ag/05-ag/ip-baslik/konu.ts';
import linkState from './ag/05-ag/link-state/konu.ts';
import tcpConnection from './ag/06-tasima/tcp-baglanti/konu.ts';
import udp from './ag/06-tasima/udp/konu.ts';
import reliableDelivery from './ag/06-tasima/guvenilir-iletim/konu.ts';
import http from './ag/07-uygulama/http/konu.ts';
import congestionControl from './ag/06-tasima/tikaniklik-kontrolu/konu.ts';
import type { NetworkTopic } from '@/lib/konu.ts';

// Sitedeki bütün konular. Yeni konu buraya eklenir.
export const topics: readonly NetworkTopic[] = [encapsulation, lineCoding, arp, cidr, dhcp, ipHeader, linkState, udp, tcpConnection, reliableDelivery, congestionControl, http];
