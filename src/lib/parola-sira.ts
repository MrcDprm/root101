import { valueKey, type Method, type User } from './parola.ts';

// Parola saklama sahnesinin değerlerini sırayla hesaplayan yardımcı. React'ten bağımsızdır; oynatıcı onu bir kez kurar.
// İşler tek tek yapılır ki PBKDF2 sayfayı bir anda yormasın. Tek bir döngü sırayı boşaltır ve döngü sürerken eklenen
// işleri de o alır. first ile eklenen işler, sırada zaten bekleyenler de dahil, en öne geçer.
// Hesap hata verirse, örneğin sayfa güvenli olmayan bir adresten açıldığı için Web Crypto yoksa, o değer null olur ve
// sıra sonraki işle sürer. Durdurulunca yarıda kalan iş sıranın başına geri konur, yeniden başlatınca kaybolmaz.

export interface HashJob {
  readonly method: Method;
  readonly user: User;
  readonly password: string;
}
export const jobKey = (j: HashJob) => valueKey(j.method, j.user, j.password);

export function makeHasher(compute: (j: HashJob) => Promise<string>, onValue: (key: string, value: string | null) => void) {
  let queue: HashJob[] = [];
  const known = new Set<string>();
  let busy = false;
  let alive = true;
  const pump = async () => {
    if (busy) return;
    busy = true;
    try {
      while (alive && queue.length) {
        const j = queue.shift()!;
        let value: string | null;
        try {
          value = await compute(j);
        } catch {
          value = null;
        }
        if (!alive) {
          queue.unshift(j);
          break;
        }
        onValue(jobKey(j), value);
      }
    } finally {
      busy = false;
    }
  };
  return {
    add(jobs: readonly HashJob[], first = false) {
      const fresh = jobs.filter((j) => !known.has(jobKey(j)));
      for (const j of fresh) known.add(jobKey(j));
      if (first) {
        const want = new Set(jobs.map(jobKey));
        queue = [...fresh, ...queue.filter((j) => want.has(jobKey(j))), ...queue.filter((j) => !want.has(jobKey(j)))];
      } else queue = [...queue, ...fresh];
      void pump();
    },
    start() {
      alive = true;
      void pump();
    },
    stop() {
      alive = false;
    },
    // Sırada bekleyen işler; testler içindir.
    pending: () => queue.map(jobKey),
  };
}
