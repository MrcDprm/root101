import type { StatePatch } from '@root101/cekirdek';
import { SIGNAL } from '@root101/cizim';
import { DATA, type FrameSpec } from '@/lib/cerceve.ts';
import { defineTopic } from '@/lib/konu.ts';

// Ayşe'nin posta sunucusu, Mehmet'in alan adının posta sunucusuna SMTP ile bir ileti teslim ediyor.
// Alan adları ve adresler belgeleme için ayrılmış örneklerdir, RFC 2606 ve RFC 5737.
const SENDER_IP = '198.51.100.25';
const MX_IP = '203.0.113.25';
const SENDER_PORT = 40322;
const MAC_SENDER = '52:54:00:3a:7c:11';
const MAC_GATEWAY = '52:54:00:9e:01:01';
const X = 2804100000;
const Y = 917300000;

const MESSAGE = 'From: ayse@example.org\r\nTo: mehmet@example.com\r\nSubject: Rapor\r\n\r\nMerhaba Mehmet, yeni rapor sende.\r\n.\r\n';

// SMTP konuşması sırasıyla: kimden, satırlar, şemadaki etiket, çerçeve adı.
const TALK: readonly { readonly fromSender: boolean; readonly text: string; readonly label: string; readonly ref: string }[] = [
  { fromSender: false, text: '220 mx.example.com ESMTP Postfix\r\n', label: '220 ESMTP', ref: 'karsilama' },
  { fromSender: true, text: 'EHLO mail.example.org\r\n', label: 'EHLO', ref: 'ehlo' },
  { fromSender: false, text: '250-mx.example.com\r\n250-PIPELINING\r\n250-SIZE 10240000\r\n250 8BITMIME\r\n', label: '250 mx.example.com', ref: 'ehlo-250' },
  { fromSender: true, text: 'MAIL FROM:<ayse@example.org>\r\n', label: 'MAIL FROM', ref: 'mail' },
  { fromSender: false, text: '250 2.1.0 Ok\r\n', label: '250 Ok', ref: 'mail-250' },
  { fromSender: true, text: 'RCPT TO:<mehmet@example.com>\r\n', label: 'RCPT TO', ref: 'rcpt' },
  { fromSender: false, text: '250 2.1.5 Ok\r\n', label: '250 Ok', ref: 'rcpt-250' },
  { fromSender: true, text: 'DATA\r\n', label: 'DATA', ref: 'data' },
  { fromSender: false, text: '354 End data with <CR><LF>.<CR><LF>\r\n', label: '354', ref: 'data-354' },
  { fromSender: true, text: MESSAGE, label: 'Subject: Rapor', ref: 'ileti' },
  { fromSender: false, text: '250 2.0.0 Ok: queued as 7B1C3\r\n', label: '250 queued', ref: 'ileti-250' },
  { fromSender: true, text: 'QUIT\r\n', label: 'QUIT', ref: 'quit' },
  { fromSender: false, text: '221 2.0.0 Bye\r\n', label: '221 Bye', ref: 'quit-221' },
];

// Sıra ve onay numaraları her satırın gerçek bayt sayısıyla ilerler.
const frames: Record<string, FrameSpec> = {};
{
  let sent = 0;
  let received = 0;
  TALK.forEach((m, i) => {
    const o = m.fromSender;
    frames[m.ref] = [
      { layer: 'eth', values: { dst: o ? MAC_GATEWAY : MAC_SENDER, src: o ? MAC_SENDER : MAC_GATEWAY, type: 0x0800 } },
      {
        layer: 'ipv4',
        values: { verihl: 0x45, tos: 0, id: 0x3a00 + i, flagsfrag: 0x4000, ttl: o ? 64 : 52, proto: 6, src: o ? SENDER_IP : MX_IP, dst: o ? MX_IP : SENDER_IP },
      },
      {
        layer: 'tcp',
        values: {
          sport: o ? SENDER_PORT : 25,
          dport: o ? 25 : SENDER_PORT,
          seq: o ? X + 1 + sent : Y + 1 + received,
          ack: o ? Y + 1 + received : X + 1 + sent,
          flags: 0x018,
          win: o ? 64240 : 65160,
          urg: 0,
        },
      },
      { layer: DATA, values: { text: m.text, title: 'Simple Mail Transfer Protocol' } },
    ];
    if (o) sent += m.text.length;
    else received += m.text.length;
  });
}

const S = 'gonderen';
const R = 'alici';
const arrows = Object.fromEntries(
  TALK.map((m, i) => [
    `ok-${m.ref}`,
    {
      kind: 'message',
      from: m.fromSender ? S : R,
      to: m.fromSender ? R : S,
      start: i + 1,
      end: i + 2,
      // Komut ve cevabı aynı adımda art arda çizilir: komut 0'dan 2'ye, cevap -1'den 1'e.
      t: i > 0 && !m.fromSender ? -1 : 0,
      label: m.label,
      frame: m.ref,
      color: m.fromSender ? SIGNAL.request : SIGNAL.reply,
    },
  ]),
);
const pair = (cmd: string, reply: string): StatePatch => ({ [`ok-${cmd}`]: { t: 2 }, [`ok-${reply}`]: { t: 1 }, cerceve: { kind: 'frame', ref: reply } });

const DIG = '$ dig +short MX example.com\n10 mx.example.com.';
const LOG = `Nov 29 18:04:12 mail postfix/smtp[2211]: 4F2A1: to=<mehmet@example.com>, relay=mx.example.com[${MX_IP}]:25, delay=0.31, status=sent (250 2.0.0 Ok: queued as 7B1C3)`;

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'e-posta',
  textPath: 'ag/07-uygulama/e-posta',
  requires: ['tcp-baglanti', 'dns'],
  related: ['dns', 'http', 'soket'],
  details: {
    gonderen: { ip: SENDER_IP, mac: MAC_SENDER },
    alici: { ip: MX_IP },
  },
  sequence: {
    lanes: [
      { id: S, device: 'server', address: 'mail.example.org' },
      { id: R, device: 'server', address: 'mx.example.com:25' },
    ],
    end: 14.6,
    unitScale: 0.82,
  },
  lab: {
    kind: 'mail',
    sender: S,
    receiver: R,
    addresses: { senderIp: SENDER_IP, mxIp: MX_IP, port: SENDER_PORT, macSender: MAC_SENDER, macGateway: MAC_GATEWAY, isn: X, irs: Y },
    lesson: { alici: 'var', tls: 'yok', kara: 'yok', lost: [] },
  },
  frames,
  timeline: {
    initial: { ...arrows, 'terminal-gonderen': { kind: 'terminal', title: 'mail.example.org', text: '$ dig +short MX example.com', highlight: -1 } },
    steps: [
      {
        id: 'karsilama',
        duration: 1200,
        patch: { 'ok-karsilama': { t: 1 }, cerceve: { kind: 'frame', ref: 'karsilama' }, 'terminal-gonderen': { text: DIG, highlight: 1 } },
      },
      { id: 'ehlo', duration: 1600, patch: pair('ehlo', 'ehlo-250') },
      { id: 'mail', duration: 1600, patch: pair('mail', 'mail-250') },
      { id: 'rcpt', duration: 1600, patch: pair('rcpt', 'rcpt-250') },
      { id: 'data', duration: 1600, patch: pair('data', 'data-354') },
      { id: 'ileti', duration: 1600, patch: { ...pair('ileti', 'ileti-250'), cerceve: { kind: 'frame', ref: 'ileti' } } },
      { id: 'quit', duration: 1600, patch: { ...pair('quit', 'quit-221'), 'terminal-gonderen': { text: `${DIG}\n$ tail -1 /var/log/mail.log\n${LOG}`, highlight: 3 } } },
      { id: 'okuma', patch: { cerceve: null, 'terminal-gonderen': { highlight: -1 } } },
    ],
  },
});
