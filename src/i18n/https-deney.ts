// HTTPS deneyinin metinleri. Adım anahtarları src/lib/https.ts'teki aşamalardan gelir.
export const httpsLabTexts = {
  tr: {
    and: 've',
    hint: 'İsteğe, okunanlara, hatlara ya da kayda tıklayıp HSTS kaydını ve saldırganı değiştir.',
    names: {},
    foot: {
      hazir: 'Kullanıcı yalnız alan adını yazar; şemayı tarayıcı seçer.',
      calisma: 'Açık giden ilk istek, araya giren saldırgana kapı açar.',
    },
    controls: {
      levers: {
        hsts: { label: 'HSTS kaydı', options: { yok: 'yok', var: 'var' } },
        saldirgan: { label: 'Saldırgan', options: { dinler: 'dinler', siyirir: 'araya girer' } },
      },
      now: 'Saldırganın eline geçen: {r}.',
      table: 'Saldırganın eline geçen',
      cells: { istek: 'ilk istek', parola: 'parola', alan: 'alan adı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Bağlantı',
      hazir: 'Kullanıcı adres çubuğuna yalnız {s} yazıyor, sonra giriş formuna parolasını girecek. Kullanıcıyla banka arasındaki kafe ağında bir saldırgan var.',
      'hazir-yok': 'Tarayıcıda {s} için HSTS kaydı yok; şema yazılmadığı için önce açık http dener.',
      'hazir-var': 'Tarayıcı {s} için HSTS kaydı tutuyor: bu site bir yıl boyunca yalnız https ile açılacak.',
      'hazir-dinler': 'Saldırgan yalnız dinliyor, trafiği değiştirmiyor.',
      'hazir-siyirir': 'Saldırgan araya girebiliyor: trafiği kendisi iletiyor ve değiştirebiliyor.',
      'sonuc-dinler': 'İlk istek açık gitti, saldırgan alan adını ve istenen sayfayı okudu. Banka 301 ile https adresine yönlendirdi; parola TLS içinde gitti ve saldırgan okuyamadı.',
      'sonuc-siyirir': 'Saldırgan bankanın yönlendirmesini kullanıcıya iletmedi; bankayla https, kullanıcıyla açık http konuştu. Adres çubuğunda kilit yoktu, kullanıcı fark etmedi ve parola {w} açık gitti.',
      'sonuc-hsts-dinler': 'Tarayıcı adresi ağa çıkmadan https yaptı; saldırgan yalnız TLS\'in ilk mesajındaki alan adını gördü.',
      'sonuc-hsts-siyirir': 'Tarayıcı adresi ağa çıkmadan https yaptı; saldırgan sıyıracak açık bir istek bulamadı. Sahte sertifika sunsaydı HSTS, uyarıyı geçme düğmesini de kaldırırdı.',
      'sonuc-ilk': 'Sorun ilk açık istekte: yönlendirme tek başına yetmez, çünkü yönlendirmenin kendisi açık gider.',
      'sonuc-onyukleme': 'HSTS kaydı ilk ziyarette alınır; hiç gidilmemiş sitelerin ilk isteğini korumak için tarayıcılar hazır bir HSTS ön yükleme listesiyle gelir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the request, what was read, the lines or the log to change the HSTS entry and the attacker.',
    names: {},
    foot: {
      hazir: 'The user types only the domain; the browser picks the scheme.',
      calisma: 'A plain first request lets an attacker in the middle step in.',
    },
    controls: {
      levers: {
        hsts: { label: 'HSTS entry', options: { yok: 'none', var: 'present' } },
        saldirgan: { label: 'Attacker', options: { dinler: 'listens', siyirir: 'steps in' } },
      },
      now: 'The attacker gets: {r}.',
      table: 'What the attacker gets',
      cells: { istek: 'first request', parola: 'password', alan: 'domain name' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Connection',
      hazir: 'The user types only {s} in the address bar and will then enter a password in the login form. There is an attacker on the cafe network between the user and the bank.',
      'hazir-yok': 'The browser has no HSTS entry for {s}; since no scheme was typed, it tries plain http first.',
      'hazir-var': 'The browser holds an HSTS entry for {s}: for a year this site opens only over https.',
      'hazir-dinler': 'The attacker only listens and does not change the traffic.',
      'hazir-siyirir': 'The attacker can step in: it forwards the traffic itself and can change it.',
      'sonuc-dinler': 'The first request went in the clear, and the attacker read the domain name and the page asked for. The bank redirected to the https address with 301; the password went inside TLS and the attacker could not read it.',
      'sonuc-siyirir': 'The attacker did not pass the redirect on to the user; it talked https to the bank and plain http to the user. There was no lock in the address bar, the user did not notice, and the password {w} went in the clear.',
      'sonuc-hsts-dinler': 'The browser made the address https before anything left the machine; the attacker saw only the domain name in the first TLS message.',
      'sonuc-hsts-siyirir': 'The browser made the address https before anything left the machine; the attacker found no plain request to strip. Had it shown a fake certificate, HSTS would also have removed the button to click past the warning.',
      'sonuc-ilk': 'The problem is the first plain request: a redirect alone is not enough, because the redirect itself goes in the clear.',
      'sonuc-onyukleme': 'The HSTS entry is learned on the first visit; to protect the first request to sites never visited, browsers ship with a built-in HSTS preload list.',
    },
  },
} as const;
