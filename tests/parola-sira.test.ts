import { describe, expect, it } from 'vitest';
import { jobKey, makeHasher, type HashJob } from '../src/lib/parola-sira.ts';

// Sahte hesap: her iş elle bitirilir ki sıra adım adım izlenebilsin.
function rig() {
  const waiting: { job: HashJob; done: (v: string) => void; fail: () => void }[] = [];
  const got: [string, string | null][] = [];
  const hasher = makeHasher(
    (job) =>
      new Promise<string>((resolve, reject) => {
        waiting.push({ job, done: resolve, fail: () => reject(new Error('Web Crypto yok')) });
      }),
    (key, value) => got.push([key, value]),
  );
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const finish = async (value = 'x') => {
    waiting.shift()!.done(value);
    await tick();
  };
  return { hasher, waiting, got, tick, finish };
}
const J = (user: HashJob['user'], method: HashJob['method'] = 'hash', password = '123456'): HashJob => ({ method, user, password });

describe('Parola hash sırası', () => {
  it('işler tek tek, eklendiği sırayla yapılır; aynı iş iki kez yapılmaz', async () => {
    const r = rig();
    r.hasher.add([J('ayse'), J('mehmet')]);
    r.hasher.add([J('ayse'), J('zeynep')]);
    expect(r.waiting).toHaveLength(1);
    expect(r.hasher.pending()).toEqual([jobKey(J('mehmet')), jobKey(J('zeynep'))]);
    await r.finish('a');
    await r.finish('m');
    await r.finish('z');
    expect(r.got).toEqual([
      [jobKey(J('ayse')), 'a'],
      [jobKey(J('mehmet')), 'm'],
      [jobKey(J('zeynep')), 'z'],
    ]);
    expect(r.waiting).toHaveLength(0);
  });

  it('first ile gelen işler, sırada bekleyenler de dahil, en öne geçer', async () => {
    const r = rig();
    r.hasher.add([J('ayse'), J('mehmet'), J('zeynep'), J('deniz')]);
    r.hasher.add([J('deniz'), J('ayse', 'yavas')], true);
    expect(r.hasher.pending()).toEqual([jobKey(J('ayse', 'yavas')), jobKey(J('deniz')), jobKey(J('mehmet')), jobKey(J('zeynep'))]);
  });

  it('hesap hata verirse değer null olur ve sıra sürer', async () => {
    const r = rig();
    r.hasher.add([J('ayse'), J('mehmet')]);
    r.waiting.shift()!.fail();
    await r.tick();
    expect(r.got).toEqual([[jobKey(J('ayse')), null]]);
    expect(r.waiting).toHaveLength(1);
    await r.finish('m');
    expect(r.got[1]).toEqual([jobKey(J('mehmet')), 'm']);
    // Döngü kilitlenmedi: yeni iş yine alınır.
    r.hasher.add([J('zeynep')]);
    expect(r.waiting).toHaveLength(1);
  });

  it('durdurulunca yarıdaki iş kaybolmaz, yeniden başlayınca yapılır', async () => {
    const r = rig();
    r.hasher.add([J('ayse'), J('mehmet')]);
    r.hasher.stop();
    await r.finish('a');
    expect(r.got).toEqual([]);
    expect(r.hasher.pending()).toEqual([jobKey(J('ayse')), jobKey(J('mehmet'))]);
    r.hasher.start();
    await r.finish('a');
    await r.finish('m');
    expect(r.got.map(([k]) => k)).toEqual([jobKey(J('ayse')), jobKey(J('mehmet'))]);
  });
});
