import { SIGNAL } from '@root101/cizim';
import { defineTopic } from '@/lib/konu.ts';

// Kayan pencere ve Go-Back-N: gönderen onay beklemeden pencere kadar çerçeve gönderir. Alıcı yalnızca sıradaki
// çerçeveyi kabul eder, sıra dışını atar ve hep beklediği numarayı onaylar. Kayıp çerçevenin zamanlayıcısı dolunca
// gönderen o çerçeveden başlayarak penceredeki her şeyi yeniden gönderir. Pencere 3 çerçeve, F1 yolda kaybolur.
// Onay numarası alıcının sıradaki beklediği çerçevedir; ACK 1, F0 geldi ve şimdi F1 bekleniyor demektir.

const G = 'gonderen';
const A = 'alici';

// Çerçeve okları ile onay okları şemanın ortasında kesişir; etiketler kendi gönderenlerine yakın durur ki çakışmasın.
// lab: deneydeki kimlik; d2.1 F2'nin ilk gönderimi, a2.1 F2'nin ilk varışıyla gönderilen onay.
const frame = (id: string, start: number, lab: string, lost = 0) => ({
  kind: 'message',
  from: G,
  to: A,
  start,
  end: start + 1,
  t: 0,
  label: id,
  color: SIGNAL.request,
  lost,
  labelAt: 0.25,
  lab,
});
const ack = (n: number, start: number, lab: string) => ({
  kind: 'message',
  from: A,
  to: G,
  start,
  end: start + 1,
  t: 0,
  label: `ACK ${n}`,
  color: SIGNAL.reply,
  lost: 0,
  labelAt: 0.25,
  lab,
});

export default defineTopic({
  kind: 'sira',
  course: 'ag',
  slug: 'akis-hata-kontrolu',
  textPath: 'ag/04-veri-bagi/akis-hata-kontrolu',
  requires: ['cerceveleme', 'crc'],
  related: ['guvenilir-iletim', 'akis-kontrolu', 'mac-ethernet'],
  sequence: {
    lanes: [
      { id: G, device: 'laptop', address: 'pencere 3' },
      { id: A, device: 'server', address: 'sıradaki 0' },
    ],
    end: 11.6,
    // Kesişen okların etiketleri arasında yarım birim kalır; birim büyütülür ki etiketler birbirine değmesin.
    unitScale: 1.4,
  },
  lab: {
    kind: 'reliable',
    sender: G,
    receiver: A,
    modes: ['gbn', 'sr'],
    windows: [1, 2, 3, 4],
    counts: [3, 4, 5, 6],
    lesson: { mode: 'gbn', window: 3, count: 4, lost: ['d1.1'] },
  },
  timeline: {
    // Her ok bir birim sürer ve tam sayılı anlarda yola çıkar; kesişen iki ok tam ortada kesişir,
    // uçlara yakın duran etiketleri yarım birim arayla ayrı kalır.
    initial: {
      'ok-f0': frame('F0', 1, 'd0.1'),
      'ok-f1': frame('F1', 2, 'd1.1', 1),
      'ok-ack1': ack(1, 2, 'a0.1'),
      'ok-f2': frame('F2', 3, 'd2.1'),
      'ok-ack1-b': { ...ack(1, 4, 'a2.1'), t: -1 },
      'ok-f3': frame('F3', 4, 'd3.1'),
      'ok-ack1-c': { ...ack(1, 5, 'a3.1'), t: -1 },
      'ok-f1-yeniden': frame('F1', 7, 'd1.2'),
      'ok-f2-yeniden': { ...frame('F2', 8, 'd2.2'), t: -1 },
      'ok-ack2': ack(2, 8, 'a1.1'),
      'ok-f3-yeniden': { ...frame('F3', 9, 'd3.2'), t: -1 },
      'ok-ack3': ack(3, 9, 'a2.2'),
      'ok-ack4': { ...ack(4, 10, 'a3.2'), t: -1 },
      // Etiket, gönderenin çizgisinde ok olmayan bir ana, bekleme süresinin sonuna yakın durur.
      zamanlayici: { kind: 'wait', lane: G, start: 2, end: 6.6, t: 0, label: 'RTO', labelAt: 0.72 },
    },
    steps: [
      { id: 'baslangic', patch: {} },
      { id: 'f0', duration: 1100, patch: { 'ok-f0': { t: 1 } } },
      { id: 'f1-kayip', duration: 1100, patch: { 'ok-f1': { t: 1 } } },
      { id: 'ack1', duration: 1100, patch: { 'ok-ack1': { t: 1 } } },
      { id: 'f2-atilir', duration: 1600, patch: { 'ok-f2': { t: 2 }, 'ok-ack1-b': { t: 1 } } },
      { id: 'kaydir', duration: 1600, patch: { 'ok-f3': { t: 2 }, 'ok-ack1-c': { t: 1 } } },
      { id: 'zaman-asimi', duration: 1400, patch: { zamanlayici: { t: 1 } } },
      { id: 'geri-don', duration: 1600, patch: { 'ok-f1-yeniden': { t: 2 }, 'ok-f2-yeniden': { t: 1 } } },
      { id: 'yeniden-son', duration: 1600, patch: { 'ok-ack2': { t: 2 }, 'ok-f3-yeniden': { t: 1 } } },
      { id: 'onaylar', duration: 1600, patch: { 'ok-ack3': { t: 2 }, 'ok-ack4': { t: 1 } } },
    ],
  },
});
