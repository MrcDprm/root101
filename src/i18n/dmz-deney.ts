// DMZ ve ağ bölümleme deneyinin metinleri. Adım anahtarları src/lib/dmz.ts'teki aşamalardan gelir.
export const dmzLabTexts = {
  tr: {
    and: 've',
    hint: 'Bağlantıya, kurallara, makinelere ya da kayda tıklayıp ağın yapısını ve iç duvarın kuralını değiştir.',
    names: {},
    foot: {
      hazir: 'Web sunucusu ele geçirilince saldırgan içeri uzanmaya çalışır.',
      calisma: 'Bölümleme, ele geçen bir makinenin zararını sınırlar.',
    },
    controls: {
      levers: {
        yapi: { label: 'Ağ', options: { duz: 'düz ağ', dmz: 'DMZ' } },
        kural: { label: 'İç duvar', options: { genis: 'her şeye izin', dar: 'yalnız DB :5432' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Saldırganın ulaştığı',
      cells: { hepsi: 'üç hizmetin hepsi', yalniz: 'yalnız DB :5432' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Saldırı',
      hazir: 'Şirketin web sunucusu internete açık. İçeride personel bilgisayarı PC ve veritabanı sunucusu DB var. Dış duvar internetten yalnız web sunucusunun 443 portuna izin veriyor. Saldırgan web uygulamasındaki bir açıkla sunucuyu ele geçirip oradan içeri uzanmaya çalışıyor.',
      'hazir-duz': 'Bütün makineler aynı iç ağda; web sunucusu {w} adresinde ve içerisiyle arasında duvar yok.',
      'hazir-dmz': 'Web sunucusu {w} adresiyle ayrı bir bölgede, DMZ içinde. DMZ ile iç ağ arasında ikinci bir duvar var.',
      'hazir-genis': 'DMZ ile iç ağ arasındaki duvar varsa, her bağlantıya izin veriyor.',
      'hazir-dar': 'DMZ ile iç ağ arasındaki duvar varsa, yalnız web sunucusunun DB 5432 portuna bağlanmasına izin veriyor; gerisi red.',
      'sonuc-duz': 'Web sunucusu ele geçince saldırgan iç ağın içindeydi. PC 445, DB 22 ve DB 5432 portlarının üçüne de ulaştı. Arada duvar olmadığı için iç duvarın kuralı bir şey değiştirmedi.',
      'sonuc-dmz-genis': 'Web sunucusu DMZ içinde olsa da iç duvar her bağlantıya izin verdiği için saldırgan {n} hizmetin hepsine ulaştı. Bölümleme ancak dar kurallarla işe yarar.',
      'sonuc-dmz-dar': 'Saldırgan yalnız uygulamanın gerçekten kullandığı DB 5432 portuna ulaştı; PC 445 ve DB 22 kapalı kaldı. Zarar web sunucusuyla ve onun erişebildiği veriyle sınırlı kaldı.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the connection, the rules, the machines or the log to change the network layout and the rule of the inner firewall.',
    names: {},
    foot: {
      hazir: 'Once the web server falls, the attacker reaches further in.',
      calisma: 'Segmentation limits the damage of one compromised machine.',
    },
    controls: {
      levers: {
        yapi: { label: 'Network', options: { duz: 'flat network', dmz: 'DMZ' } },
        kural: { label: 'Inner firewall', options: { genis: 'allow everything', dar: 'only DB :5432' } },
      },
      now: 'Result: {r}.',
      table: 'What the attacker reached',
      cells: { hepsi: 'all three services', yalniz: 'only DB :5432' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Attack',
      hazir: 'The company web server is open to the internet. Inside there is a staff computer, PC, and a database server, DB. The outer firewall allows only port 443 of the web server from the internet. The attacker takes over the server through a flaw in the web app and tries to reach further in from there.',
      'hazir-duz': 'All machines are on the same inside network; the web server is at {w} with no firewall between it and the inside.',
      'hazir-dmz': 'The web server is at {w} in a separate zone, the DMZ. A second firewall stands between the DMZ and the inside network.',
      'hazir-genis': 'If there is a firewall between the DMZ and the inside, it allows every connection.',
      'hazir-dar': 'If there is a firewall between the DMZ and the inside, it allows only the web server to connect to port 5432 of DB; the rest is denied.',
      'sonuc-duz': 'Once the web server fell, the attacker was inside the network. It reached all three of PC 445, DB 22 and DB 5432. With no firewall between, the rule of the inner firewall changed nothing.',
      'sonuc-dmz-genis': 'Even with the web server in the DMZ, the inner firewall allowed every connection, so the attacker reached all {n} services. Segmentation only works with narrow rules.',
      'sonuc-dmz-dar': 'The attacker reached only DB 5432, which the app really uses; PC 445 and DB 22 stayed closed. The damage stayed limited to the web server and the data it can reach.',
    },
  },
} as const;
