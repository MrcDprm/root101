// Kullanıcılar ve ayrıcalıklar deneyinin metinleri. Adım anahtarları src/lib/ayricalik.ts'teki aşamalardan gelir.
export const ayricalikLabTexts = {
  tr: {
    and: 've',
    hint: 'Sürece, dosyalara, program kutusuna ya da kayda tıklayıp setuid bitini ve programın sahibini değiştir.',
    names: {},
    foot: {
      hazir: 'Her sürecin gerçek ve etkin kullanıcısı vardır.',
      calisma: 'İzin denetimi etkin kullanıcıyla yapılır.',
    },
    controls: {
      levers: {
        setuid: { label: 'setuid biti', options: { yok: 'kapalı', var: 'açık' } },
        sahip: { label: 'Programın sahibi', options: { root: 'root', ayse: 'ayse' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Etkin kullanıcı ve okunan',
      cells: { sonuc: '{e} olarak {a}/{n}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'ali, sahibi {o} olan yedekle programını çalıştıracak. Program shadow, not.txt ve plan.md dosyalarını okumak isteyecek.',
      'hazir-yok': 'setuid biti kapalı; süreç çalıştıranın kimliğiyle, ali olarak çalışır.',
      'hazir-var': 'setuid biti açık; süreç programın sahibinin kimliğiyle, {o} olarak çalışır.',
      sonuc: 'Etkin kullanıcı {e}; {a} dosya okundu, {d} dosya reddedildi.',
      'sonuc-root': 'root okuma denetimine takılmaz. Bu yüzden iyi yazılmış bir setuid root program root yetkisini yalnız gerektiği an kullanır ve sonra bırakır; en az ayrıcalık ilkesi budur.',
      'sonuc-normal': 'Süreç ali olarak çalıştı ve ali yalnız kendi dosyasını okuyabildi.',
      'sonuc-kayip': 'Süreç ayse olarak çalıştığı için not.txt okundu, ama ali\'nin kendi dosyası plan.md reddedildi.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the process, the files, the program box or the log to change the setuid bit and the owner of the program.',
    names: {},
    foot: {
      hazir: 'Every process has a real and an effective user.',
      calisma: 'Permission checks use the effective user.',
    },
    controls: {
      levers: {
        setuid: { label: 'setuid bit', options: { yok: 'clear', var: 'set' } },
        sahip: { label: 'Owner of the program', options: { root: 'root', ayse: 'ayse' } },
      },
      now: 'Result: {r}.',
      table: 'Effective user and files read',
      cells: { sonuc: 'as {e}, {a}/{n}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'ali will run yedekle, a program owned by {o}. The program will ask to read the files shadow, not.txt and plan.md.',
      'hazir-yok': 'The setuid bit is clear; the process runs as the user who started it, ali.',
      'hazir-var': 'The setuid bit is set; the process runs as the owner of the program, {o}.',
      sonuc: 'The effective user is {e}; files read: {a}, denied: {d}.',
      'sonuc-root': 'root is not stopped by read checks. That is why a well written setuid root program uses root rights only at the moment it needs them and then drops them; this is the principle of least privilege.',
      'sonuc-normal': 'The process ran as ali, and ali could read only their own file.',
      'sonuc-kayip': 'The process ran as ayse, so not.txt was read, but the own file of ali, plan.md, was denied.',
    },
  },
} as const;
