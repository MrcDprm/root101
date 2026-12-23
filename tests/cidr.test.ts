import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { CIDR_STEP_IDS, cidrInfo, cidrTimeline, maskOf, parseCidr, toBits, toDotted, type CidrInput } from '../src/lib/hesap/cidr.ts';
import { grouped } from '../src/lib/hesap/yazi.ts';

const parse = (s: string): CidrInput => {
  const r = parseCidr(s);
  if (!r.ok) throw new Error(`ayrıştırılamadı: ${s}`);
  return r.value;
};

const dotted = (s: string) => {
  const i = cidrInfo(parse(s));
  return {
    mask: toDotted(i.mask),
    network: toDotted(i.network),
    broadcast: toDotted(i.broadcast),
    first: toDotted(i.first),
    last: toDotted(i.last),
    hosts: i.hosts,
  };
};

describe('cidrInfo', () => {
  it('sayfadaki örnek: 192.168.10.77/26', () => {
    expect(dotted('192.168.10.77/26')).toEqual({
      mask: '255.255.255.192',
      network: '192.168.10.64',
      broadcast: '192.168.10.127',
      first: '192.168.10.65',
      last: '192.168.10.126',
      hosts: 62,
    });
  });

  it('Kurose ve Ross 4.3.2 örneği: 200.23.16.0/23', () => {
    expect(dotted('200.23.16.0/23')).toMatchObject({ mask: '255.255.254.0', network: '200.23.16.0', broadcast: '200.23.17.255', hosts: 510 });
  });

  it('sekizli sınırında olmayan önekler ve büyük bloklar', () => {
    expect(dotted('10.37.200.9/13')).toMatchObject({ mask: '255.248.0.0', network: '10.32.0.0', broadcast: '10.39.255.255', hosts: 524286 });
    expect(dotted('172.16.5.4/12')).toMatchObject({ network: '172.16.0.0', broadcast: '172.31.255.255' });
  });

  it('uç durumlar: /0, /30, /31 ve /32', () => {
    expect(dotted('8.8.8.8/0')).toMatchObject({ mask: '0.0.0.0', network: '0.0.0.0', broadcast: '255.255.255.255', hosts: 4294967294 });
    expect(dotted('192.168.1.5/30')).toMatchObject({ network: '192.168.1.4', first: '192.168.1.5', last: '192.168.1.6', hosts: 2 });
    expect(dotted('192.168.1.5/31')).toMatchObject({ network: '192.168.1.4', first: '192.168.1.4', last: '192.168.1.5', hosts: 2 });
    expect(dotted('192.168.1.5/32')).toMatchObject({ network: '192.168.1.5', broadcast: '192.168.1.5', first: '192.168.1.5', hosts: 1 });
  });

  it('en üst bit 1 olan adreslerde işaret hatası yok', () => {
    expect(dotted('255.255.255.255/24')).toMatchObject({ network: '255.255.255.0', broadcast: '255.255.255.255' });
    expect(maskOf(32)).toBe(0xffffffff);
    expect(toBits(maskOf(26))).toBe('11111111111111111111111111000000');
  });
});

describe('parseCidr', () => {
  it('geçerli girdiyi boşluklarıyla da kabul eder', () => {
    expect(parse(' 10.0.0.1 / 8 ')).toEqual({ ip: 167772161, prefix: 8 });
  });

  it('hatalı girdiyi türüyle reddeder', () => {
    expect(parseCidr('')).toEqual({ ok: false, error: 'format' });
    expect(parseCidr('192.168.1.1')).toEqual({ ok: false, error: 'format' });
    expect(parseCidr('192.168.1.256/24')).toEqual({ ok: false, error: 'ip' });
    expect(parseCidr('192.168.1/24')).toEqual({ ok: false, error: 'ip' });
    expect(parseCidr('192.168.1.1/33')).toEqual({ ok: false, error: 'prefix' });
    expect(parseCidr('192.168.1.1/-1')).toEqual({ ok: false, error: 'format' });
    expect(parseCidr('abc/24')).toEqual({ ok: false, error: 'format' });
  });
});

describe('cidrTimeline', () => {
  it('yedi adım üretir; /31 ve /32 için özel aralık adımını kullanır', () => {
    const ids = (s: string) => cidrTimeline(parse(s)).steps.map((x) => x.id);
    expect(ids('192.168.10.77/26')).toEqual(['adres', 'onek', 'maske', 'ag', 'yayin', 'aralik', 'ozet']);
    expect(ids('192.168.10.77/31')).toContain('aralik-ozel');
    for (const s of ['1.2.3.4/0', '1.2.3.4/32']) for (const id of ids(s)) expect(CIDR_STEP_IDS).toContain(id);
  });

  it('son adımda bütün satırlar ve ipcalc çıktısı yerinde', () => {
    const states = resolveStates(cidrTimeline(parse('192.168.10.77/26')));
    const last = states[states.length - 1] ?? {};
    expect(last['satir-ag']?.value).toBe('192.168.10.64');
    expect(last['satir-yayin']?.bits).toBe(toBits(cidrInfo(parse('192.168.10.77/26')).broadcast));
    expect(String(last.terminal?.text)).toContain('Hosts/Net: 62');
    expect(last.degerler?.sayi).toBe(grouped(62));
  });
});
