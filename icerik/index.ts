import encapsulation from './ag/02-katmanli-mimari/kapsulleme/konu.ts';
import lineCoding from './ag/03-fiziksel/hat-kodlama/konu.ts';
import macEthernet from './ag/04-veri-bagi/mac-ethernet/konu.ts';
import arp from './ag/04-veri-bagi/arp/konu.ts';
import parityChecksum from './ag/04-veri-bagi/eslik-checksum/konu.ts';
import crc from './ag/04-veri-bagi/crc/konu.ts';
import hamming from './ag/04-veri-bagi/hamming/konu.ts';
import ipv4Address from './ag/05-ag/ipv4-adres/konu.ts';
import cidr from './ag/05-ag/cidr/konu.ts';
import distanceVector from './ag/05-ag/distance-vector/konu.ts';
import subnetting from './ag/05-ag/alt-aglar/konu.ts';
import routingTable from './ag/05-ag/yonlendirme-tablosu/konu.ts';
import dhcp from './ag/05-ag/dhcp/konu.ts';
import nat from './ag/05-ag/nat/konu.ts';
import ipHeader from './ag/05-ag/ip-baslik/konu.ts';
import linkState from './ag/05-ag/link-state/konu.ts';
import tcpConnection from './ag/06-tasima/tcp-baglanti/konu.ts';
import udp from './ag/06-tasima/udp/konu.ts';
import reliableDelivery from './ag/06-tasima/guvenilir-iletim/konu.ts';
import flowControl from './ag/06-tasima/akis-kontrolu/konu.ts';
import http from './ag/07-uygulama/http/konu.ts';
import email from './ag/07-uygulama/e-posta/konu.ts';
import socketProgramming from './ag/07-uygulama/soket/konu.ts';
import congestionControl from './ag/06-tasima/tikaniklik-kontrolu/konu.ts';
import type { NetworkTopic } from '@/lib/konu.ts';

// Sitedeki bütün konular. Yeni konu buraya eklenir.
export const topics: readonly NetworkTopic[] = [encapsulation, lineCoding, parityChecksum, crc, hamming, macEthernet, arp, ipv4Address, cidr, subnetting, routingTable, dhcp, nat, ipHeader, distanceVector, linkState, udp, tcpConnection, reliableDelivery, flowControl, congestionControl, http, email, socketProgramming];
