import { SIGNAL } from '@root101/cizim';
import type { FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// Ev ağı: dizüstü bilgisayar ağa yeni bağlandı, adres dağıtan DHCP sunucusu evdeki router.
const MAC_CLIENT = 'a4:83:e7:2c:10:5b';
const MAC_ROUTER = 'c8:d3:ff:41:7a:02';
const ROUTER_IP = '192.168.1.1';
const OFFERED = '192.168.1.23';
const ANY = '0.0.0.0';
const ALL = '255.255.255.255';
const XID = 0x3903f326;
const RENEW_XID = 0x7a11c05e;

// Sunucunun verdiği ayarlar: kira bir gün, yenileme yarısında; maske, ağ geçidi ve DNS.
const SETTINGS = `54=${ROUTER_IP};51=86400;58=43200;1=255.255.255.0;3=${ROUTER_IP};6=${ROUTER_IP}`;

interface Message {
  readonly fromClient: boolean;
  // Kimden kime: yayın, istemci 0.0.0.0'dan herkese; tek hedefli, iki adres arasında.
  readonly broadcast: boolean;
  readonly src: string;
  readonly dst: string;
  readonly ipId: number;
  readonly xid: number;
  readonly secs: number;
  readonly ciaddr: string;
  readonly yiaddr: string;
  readonly msg: string;
  readonly options: string;
}

function frame(m: Message): FrameSpec {
  const ethDst = m.broadcast ? 'ff:ff:ff:ff:ff:ff' : m.fromClient ? MAC_ROUTER : MAC_CLIENT;
  return [
    { layer: 'eth', values: { dst: ethDst, src: m.fromClient ? MAC_CLIENT : MAC_ROUTER, type: 0x0800 } },
    {
      layer: 'ipv4',
      values: { verihl: 0x45, tos: m.fromClient ? 0x10 : 0, id: m.ipId, flagsfrag: 0, ttl: 64, proto: 17, src: m.src, dst: m.dst },
    },
    { layer: 'udp', values: { sport: m.fromClient ? 68 : 67, dport: m.fromClient ? 67 : 68 } },
    {
      layer: 'dhcp',
      values: {
        msg: m.msg,
        op: m.fromClient ? 1 : 2,
        htype: 1,
        hlen: 6,
        hops: 0,
        xid: m.xid,
        secs: m.secs,
        flags: 0,
        ciaddr: m.ciaddr,
        yiaddr: m.yiaddr,
        siaddr: ANY,
        giaddr: ANY,
        chaddr: MAC_CLIENT,
        cookie: 0x63825363,
      },
    },
    { layer: 'dhcp-opt', values: { list: `${m.options};255` } },
  ];
}

const C = 'istemci';
const S = 'sunucu';
// lab: deneydeki kimlik; discover.1 ilk DISCOVER, renewack.1 ilk yenilemenin cevabı.
const message = (from: string, start: number, label: string, ref: string, lab: string) => ({
  kind: 'message',
  from,
  to: from === C ? S : C,
  start,
  end: start + 1,
  t: 0,
  label,
  frame: ref,
  color: from === C ? SIGNAL.request : SIGNAL.reply,
  lab,
});
const state = (at: number, text: string) => ({ kind: 'state', lane: C, at, text });

const DHCLIENT = '$ sudo dhclient -v eth0';
const LOG = [
  'DHCPDISCOVER on eth0 to 255.255.255.255 port 67 interval 3',
  `DHCPOFFER of ${OFFERED} from ${ROUTER_IP}`,
  `DHCPREQUEST for ${OFFERED} on eth0 to 255.255.255.255 port 67`,
  `DHCPACK of ${OFFERED} from ${ROUTER_IP}`,
  `bound to ${OFFERED} -- renewal in 43200 seconds.`,
  `DHCPREQUEST for ${OFFERED} on eth0 to ${ROUTER_IP} port 67`,
  `DHCPACK of ${OFFERED} from ${ROUTER_IP}`,
  `bound to ${OFFERED} -- renewal in 43200 seconds.`,
];
const log = (n: number, highlight = n) => ({ text: [DHCLIENT, ...LOG.slice(0, n)].join('\n'), highlight });
const IP = [
  '$ ip -4 addr show eth0',
  `    inet ${OFFERED}/24 brd 192.168.1.255 scope global dynamic eth0`,
  '       valid_lft 86400sec preferred_lft 86400sec',
  '$ ip route',
  `default via ${ROUTER_IP} dev eth0`,
].join('\n');

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'dhcp',
  textPath: 'ag/05-ag/dhcp',
  requires: ['ipv4-adres', 'udp'],
  related: ['arp', 'nat', 'ip-baslik'],
  details: {
    istemci: { mac: MAC_CLIENT },
    sunucu: { ip: ROUTER_IP, mac: MAC_ROUTER },
  },
  sequence: {
    lanes: [
      { id: C, device: 'laptop', address: MAC_CLIENT },
      { id: S, device: 'router', address: `${ROUTER_IP}:67` },
    ],
    end: 9,
  },
  lab: {
    kind: 'dhcp',
    client: C,
    server: S,
    addresses: { macClient: MAC_CLIENT, macRouter: MAC_ROUTER, routerIp: ROUTER_IP, offered: OFFERED, second: '192.168.1.57' },
    lesson: { server: 'open', renew: 'ack', lost: [] },
  },
  frames: {
    discover: frame({ fromClient: true, broadcast: true, src: ANY, dst: ALL, ipId: 0, xid: XID, secs: 0, ciaddr: ANY, yiaddr: ANY, msg: 'Discover', options: '53=1;55=1,3,6' }),
    offer: frame({ fromClient: false, broadcast: false, src: ROUTER_IP, dst: OFFERED, ipId: 0x4a11, xid: XID, secs: 0, ciaddr: ANY, yiaddr: OFFERED, msg: 'Offer', options: `53=2;${SETTINGS}` }),
    request: frame({
      fromClient: true,
      broadcast: true,
      src: ANY,
      dst: ALL,
      ipId: 0,
      xid: XID,
      secs: 3,
      ciaddr: ANY,
      yiaddr: ANY,
      msg: 'Request',
      options: `53=3;54=${ROUTER_IP};50=${OFFERED};55=1,3,6`,
    }),
    ack: frame({ fromClient: false, broadcast: false, src: ROUTER_IP, dst: OFFERED, ipId: 0x4a12, xid: XID, secs: 0, ciaddr: ANY, yiaddr: OFFERED, msg: 'ACK', options: `53=5;${SETTINGS}` }),
    renew: frame({
      fromClient: true,
      broadcast: false,
      src: OFFERED,
      dst: ROUTER_IP,
      ipId: 0x1d03,
      xid: RENEW_XID,
      secs: 0,
      ciaddr: OFFERED,
      yiaddr: ANY,
      msg: 'Request',
      options: '53=3;55=1,3,6',
    }),
    'renew-ack': frame({
      fromClient: false,
      broadcast: false,
      src: ROUTER_IP,
      dst: OFFERED,
      ipId: 0x5b20,
      xid: RENEW_XID,
      secs: 0,
      ciaddr: OFFERED,
      yiaddr: OFFERED,
      msg: 'ACK',
      options: `53=5;${SETTINGS}`,
    }),
  },
  timeline: {
    initial: {
      'ok-discover': message(C, 1, 'DISCOVER', 'discover', 'discover.1'),
      'ok-offer': message(S, 2, `OFFER ${OFFERED}`, 'offer', 'offer.1'),
      'ok-request': message(C, 3, `REQUEST ${OFFERED}`, 'request', 'request.1'),
      'ok-ack': message(S, 4, `ACK ${OFFERED}`, 'ack', 'ack.1'),
      'ok-renew': message(C, 6.4, `REQUEST ${OFFERED}`, 'renew', 'renew.1'),
      'ok-renew-ack': message(S, 7.4, `ACK ${OFFERED}`, 'renew-ack', 'renewack.1'),
      bekleme: { kind: 'wait', lane: C, start: 5, end: 6.4, t: 0, label: 'T1' },
      'durum-init': state(0, 'INIT'),
      'terminal-dhclient': { kind: 'terminal', title: 'dhclient', text: DHCLIENT, highlight: -1 },
    },
    steps: [
      { id: 'baslangic', patch: { 'terminal-dhclient': { highlight: 0 } } },
      {
        id: 'discover',
        duration: 1400,
        patch: { 'ok-discover': { t: 1 }, 'durum-selecting': state(1, 'SELECTING'), cerceve: { kind: 'frame', ref: 'discover' }, 'terminal-dhclient': log(1) },
      },
      { id: 'offer', duration: 1400, patch: { 'ok-offer': { t: 1 }, cerceve: { ref: 'offer' }, 'terminal-dhclient': log(2) } },
      {
        id: 'request',
        duration: 1400,
        patch: { 'ok-request': { t: 1 }, 'durum-requesting': state(3, 'REQUESTING'), cerceve: { ref: 'request' }, 'terminal-dhclient': log(3) },
      },
      {
        id: 'ack',
        duration: 1400,
        patch: { 'ok-ack': { t: 1 }, 'durum-bound': state(5, 'BOUND'), cerceve: { ref: 'ack' }, 'terminal-dhclient': log(5, 4) },
      },
      {
        id: 'kullanim',
        patch: { cerceve: null, 'terminal-dhclient': { highlight: -1 }, 'terminal-ip': { kind: 'terminal', title: 'ip', text: IP, highlight: 1 } },
      },
      {
        id: 'yenileme',
        duration: 1800,
        patch: {
          bekleme: { t: 1 },
          'ok-renew': { t: 1 },
          'durum-renewing': state(6.4, 'RENEWING'),
          cerceve: { kind: 'frame', ref: 'renew' },
          'terminal-dhclient': log(6),
          'terminal-ip': { highlight: -1 },
        },
      },
      {
        id: 'yenileme-ack',
        duration: 1400,
        patch: { 'ok-renew-ack': { t: 1 }, 'durum-bound-2': state(8.4, 'BOUND'), cerceve: { ref: 'renew-ack' }, 'terminal-dhclient': log(8, 7) },
      },
    ],
  },
});
