import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { encodeFrame, frameView } from '../src/lib/cerceve.ts';
import { COVERS, JOBS, jobFrame, mapping, mappingFocus, MAPPING_LESSON, osiPart, tcpipPart, TCPIP_LAYERS, type Job } from '../src/lib/esleme.ts';
import { OSI_LAYERS } from '../src/lib/osi.ts';

// Çerçevedeki her başlığın TCP/IP katmanı. ICMP, IP'nin içinde taşındığı için internet katmanındadır.
const LAYER_OF: Readonly<Record<string, string>> = { eth: 'ag-erisimi', ipv4: 'internet', icmp: 'internet', tcp: 'tasima', udp: 'tasima', tls: 'uygulama', dns: 'uygulama', 'dns-rr': 'uygulama' };

describe('OSI ve TCP/IP eşlemesi', () => {
  it('her OSI katmanı tek bir TCP/IP katmanına düşer, sıra korunur', () => {
    expect(TCPIP_LAYERS.flatMap((l) => COVERS[l])).toEqual([...OSI_LAYERS]);
  });

  it.each(JOBS)('%s: TCP/IP katmanındaki protokoller kapsadığı OSI katmanlarınınkilerle aynı', (job) => {
    const { protocols } = mapping(job).spec;
    for (const l of TCPIP_LAYERS) expect(protocols[tcpipPart(l)]).toEqual(COVERS[l].flatMap((o) => protocols[osiPart(o)] ?? []));
  });

  it.each(JOBS)('%s: taşıma katmanı yalnızca çerçevede TCP ya da UDP yoksa boş', (job) => {
    const frame = jobFrame(job);
    const transport = frame.filter((l) => LAYER_OF[l.layer] === 'tasima').map((l) => l.layer.toUpperCase());
    expect(mapping(job).spec.protocols['tcpip-tasima']).toEqual(transport);
  });

  it.each([
    ['web', 151, 6],
    ['dns', 71, 17],
    ['ping', 98, 1],
  ] as const)('%s: Wireshark %i bayt, IP başlığının Protocol alanı %i', (job, bytes, proto) => {
    const run = mapping(job);
    expect(encodeFrame(jobFrame(job)).bytes).toHaveLength(bytes);
    expect(run.vars.wireshark).toBe(String(bytes));
    expect(run.vars.protoNo).toBe(String(proto));
    expect(frameView(jobFrame(job), 'tr').layers[1]?.fields.find((f) => f.id === '1.proto')?.line).toContain(`(${proto})`);
  });

  it('ping çerçevesi Ethernet, IPv4, ICMP yankı isteği ve 56 bayt veriden oluşur', () => {
    const view = frameView(jobFrame('ping'), 'tr');
    expect(view.layers.map((l) => l.title.split(',')[0])).toEqual(['Ethernet II', 'Internet Protocol Version 4', 'Internet Control Message Protocol', 'Data (56 bytes)']);
    expect(view.layers[2]?.fields[0]?.line).toBe('Type: Echo (ping) request (8)');
  });

  it.each(JOBS)('%s: altı adım, odak sırayla dört TCP/IP katmanında, ilk ve son adımda odak yok', (job: Job) => {
    const states = resolveStates(mapping(job).timeline);
    expect(states.map((s) => mappingFocus(s))).toEqual([null, 'uygulama', 'tasima', 'internet', 'ag-erisimi', null]);
  });

  it('işe göre anlatımı değişen adımların kimliği farklı; web dersin işidir', () => {
    expect(MAPPING_LESSON).toBe('web');
    expect(mapping('web').timeline.steps.map((s) => s.id)).toEqual(['iki-model', 'uygulama', 'tasima', 'internet', 'ag-erisimi', 'wireshark']);
    expect(mapping('dns').timeline.steps.map((s) => s.id)).toEqual(['iki-model', 'uygulama-dns', 'tasima-dns', 'internet', 'ag-erisimi', 'wireshark']);
    expect(mapping('ping').timeline.steps.map((s) => s.id)).toEqual(['iki-model', 'uygulama-ping', 'tasima-ping', 'internet-ping', 'ag-erisimi', 'wireshark']);
  });

  it('terminaller: curl, dig ve ping; işaretli satır isteğin gittiği satır', () => {
    const term = (job: Job) => {
      const t = resolveStates(mapping(job).timeline)[0]?.['terminal-istemci'];
      return { title: t?.title, line: String(t?.text).split('\n')[Number(t?.highlight)] };
    };
    expect(term('web')).toEqual({ title: 'curl', line: '> GET / HTTP/1.1' });
    expect(term('dns').title).toBe('dig');
    expect(term('ping')).toEqual({ title: 'ping', line: 'PING 192.168.1.50 (192.168.1.50) 56(84) bytes of data.' });
  });
});
