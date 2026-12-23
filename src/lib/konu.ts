import type { Timeline } from '@root101/cekirdek';
import type { SceneSpec } from '@root101/cizim';
import type { FrameSpec } from './cerceve.ts';
import type { LabConfig } from './deney.ts';
import type { SeqLab } from './sira-senaryo.ts';
import type { GeneratorId } from './hesap/index.ts';
import type { SequenceSpec } from './sira.ts';
import type { StackSpec } from './yigin.ts';
import type { StackLab } from './yigin-deney.ts';
import type { Job, MappingSpec } from './esleme.ts';
import type { CsmaParams } from './csma.ts';
import type { Course } from '../../icerik/katalog.ts';

// Her konunun ortak kısmı. Metinler aynı klasördeki tr.mdx ve en.mdx'tedir.
interface BaseTopic {
  // Konunun dersi; klasörü icerik/<ders>/ altındadır ve ünitesi dersin aralığındadır, karar 003.
  readonly course: Course;
  readonly slug: string;
  // İçerik koleksiyonundaki metin dosyalarının yolu, dil eki olmadan.
  readonly textPath: string;
  // Önce bunları bil ve ilgili konular; ders kataloğundaki konu adları.
  readonly requires?: readonly string[];
  readonly related?: readonly string[];
}

// Masa sahnesinde cihazlarla anlatılan konu; adımlar elle yazılır.
export interface SceneTopic extends BaseTopic {
  readonly kind: 'masa';
  readonly scene: SceneSpec;
  readonly timeline: Timeline;
  // Adımlarda kabloda görünen çerçeveler; Wireshark paneli bunları gösterir.
  readonly frames?: Readonly<Record<string, FrameSpec>>;
  // Cihazların adresleri; bilgi kartında gösterilir. Adlar ve roller dil dosyalarındadır.
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
  // Varsa sahne bir deney masasıdır: kullanıcı cihazları seçip ping atar, kablo çıkarır, kasayı değiştirir.
  readonly lab?: LabConfig;
}

// Adımları algoritmanın kendisi üretir; kullanıcı girdiyi değiştirince adımlar yeniden üretilir.
export interface ComputedTopic extends BaseTopic {
  readonly kind: 'hesap';
  readonly generator: GeneratorId;
  // Sayfa açılınca kullanılan örnek girdi.
  readonly input: string;
}

// İki cihaz arasındaki mesajların sırasıyla anlatılan konu, örneğin TCP bağlantısı; adımlar elle yazılır.
export interface SequenceTopic extends BaseTopic {
  readonly kind: 'sira';
  readonly sequence: SequenceSpec;
  readonly timeline: Timeline;
  readonly frames?: Readonly<Record<string, FrameSpec>>;
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
  // Varsa kullanıcı pencereyi, yöntemi ve kaybolan okları değiştirip konuşmayı yeniden oynatır.
  readonly lab?: SeqLab;
}

// Verinin katmanlar arasında inip çıktığı konu, örneğin kapsülleme; adımlar elle yazılır.
// Katmanların ve blokların ad ve görevleri dil dosyasının cihazlar bölümünde, birim adları cerceveler bölümündedir.
export interface StackTopic extends BaseTopic {
  readonly kind: 'yigin';
  readonly stack: StackSpec;
  readonly timeline: Timeline;
  readonly frames?: Readonly<Record<string, FrameSpec>>;
  readonly details?: Readonly<Record<string, { readonly ip?: string; readonly mac?: string }>>;
  // Varsa kişi blokları seçip protokolleri değiştirir; adımlar seçilen protokollerle yeniden üretilir.
  readonly lab?: StackLab;
}

// İki modelin katmanlarını yan yana eşleyen konu, örneğin TCP/IP modeli; kişi bir iş seçer, adımlar ona göre üretilir.
export interface MappingTopic extends BaseTopic {
  readonly kind: 'esleme';
  readonly mapping: MappingSpec;
  readonly timeline: Timeline;
  readonly frames: Readonly<Record<string, FrameSpec>>;
  readonly lab: Job;
}

// Ortak kabloda çakışmayı uzay-zaman şemasıyla anlatan konu, CSMA/CD; adımlar benzetimden üretilir.
export interface CollisionTopic extends BaseTopic {
  readonly kind: 'carpisma';
  readonly timeline: Timeline;
  readonly lab: CsmaParams;
  readonly frames?: undefined;
}

// İki switch, trunk ve router ile VLAN'ları anlatan konu; adımlar ve deney src/lib/vlan.ts benzetiminden gelir.
export interface VlanTopic extends BaseTopic {
  readonly kind: 'vlan';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Dört switch ile Spanning Tree'yi anlatan konu; adımlar ve deney src/lib/stp.ts benzetiminden gelir.
export interface StpTopic extends BaseTopic {
  readonly kind: 'stp';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// AP ve üç istasyonla 802.11 CSMA/CA'yı anlatan konu; adımlar ve deney src/lib/csmaca.ts benzetiminden gelir.
export interface CsmacaTopic extends BaseTopic {
  readonly kind: 'csmaca';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Altı otonom sistemle BGP'yi anlatan konu; adımlar ve deney src/lib/bgp.ts benzetiminden gelir.
export interface BgpTopic extends BaseTopic {
  readonly kind: 'bgp';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// İstemci ile sunucu arasında dört router ile IPv6'ya geçişi anlatan konu; adımlar ve deney src/lib/gecis.ts benzetiminden gelir.
export interface GecisTopic extends BaseTopic {
  readonly kind: 'gecis';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bir sunucuya bağlanan iki istemciyle port ve çoğullamayı anlatan konu; adımlar ve deney src/lib/coklama.ts benzetiminden gelir.
export interface CoklamaTopic extends BaseTopic {
  readonly kind: 'coklama';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Kaynak, verici, gürültülü kanal, alıcı ve hedefle haberleşme modelini anlatan konu; adımlar ve deney
// src/lib/haberlesme.ts benzetiminden gelir.
export interface HaberlesmeTopic extends BaseTopic {
  readonly kind: 'haberlesme';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Aynı sesin analog ve sayısal iki yoldan gönderildiği konu; adımlar ve deney src/lib/analog.ts benzetiminden gelir.
export interface AnalogTopic extends BaseTopic {
  readonly kind: 'analog';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Aynı mesajın uydu ve fiberden gönderildiği, iletim ve yayılma gecikmesini anlatan konu; adımlar ve deney
// src/lib/bant.ts benzetiminden gelir.
export interface BantTopic extends BaseTopic {
  readonly kind: 'bant';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// PAN, LAN, MAN ve WAN'ın iç içe çizildiği, telefondan çıkan mesajın geçtiği ağları anlatan konu; adımlar ve deney
// src/lib/agturleri.ts benzetiminden gelir.
export interface AgTurleriTopic extends BaseTopic {
  readonly kind: 'agturleri';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Aynı bilgisayarların beş bağlantı biçimini ve arızaların sonucunu anlatan konu; adımlar ve deney src/lib/topoloji.ts
// benzetiminden gelir.
export interface TopolojiTopic extends BaseTopic {
  readonly kind: 'topoloji';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bir dosyanın istemci sunucu ve eşler arası yollarla N kişiye dağıtılmasını anlatan konu; adımlar ve deney
// src/lib/dagitim.ts benzetiminden gelir.
export interface DagitimTopic extends BaseTopic {
  readonly kind: 'dagitim';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Aynı mesajın devre anahtarlama ve paket anahtarlamayla gönderilmesini ve hattın kullanıcılar arasında paylaşımını
// anlatan konu; adımlar ve deney src/lib/anahtarlama.ts benzetiminden gelir.
export interface AnahtarlamaTopic extends BaseTopic {
  readonly kind: 'anahtarlama';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bir paketin bir yönlendiriciden ötekine giderken yaşadığı dört gecikmeyi anlatan konu; adımlar ve deney
// src/lib/gecikme.ts benzetiminden gelir.
export interface GecikmeTopic extends BaseTopic {
  readonly kind: 'gecikme';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Erişim, bölgesel ve 1. kademe ağların, IXP'nin ve içerik ağlarının internetteki yerini ve paketin yolunu anlatan
// konu; adımlar ve deney src/lib/internet.ts benzetiminden gelir.
export interface InternetTopic extends BaseTopic {
  readonly kind: 'internet';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Aynı verinin bükümlü çift, koaks, fiber ve kablosuz ortamdan gidişini, kaybı ve paraziti anlatan konu; adımlar ve deney
// src/lib/ortam.ts benzetiminden gelir.
export interface OrtamTopic extends BaseTopic {
  readonly kind: 'ortam';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// OK mesajının paralel ve seri yoldan gidişini, kaymanın paralel yolun saatini nasıl sınırladığını anlatan konu; adımlar
// ve deney src/lib/seri.ts benzetiminden gelir.
export interface SeriTopic extends BaseTopic {
  readonly kind: 'seri';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// NET mesajının asenkron çerçevelerle ve senkron blokla gidişini, kaymayı ve saat kurtarmayı anlatan konu; adımlar
// ve deney src/lib/senkron.ts benzetiminden gelir.
export interface SenkronTopic extends BaseTopic {
  readonly kind: 'senkron';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bitlerin ASK, FSK, BPSK, QPSK ve 16-QAM ile taşıyıcıya binişini ve gürültünün karar hatalarını anlatan konu; adımlar
// ve deney src/lib/modulasyon.ts benzetiminden gelir.
export interface ModulasyonTopic extends BaseTopic {
  readonly kind: 'modulasyon';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// İletim modları: A ve B'nin çerçeveleri tek yönlü, yarım ve tam çift yönlü hatta gönderilir; adımlar
// src/lib/iletimmod.ts'teki aşamalardan gelir.
export interface IletimModTopic extends BaseTopic {
  readonly kind: 'iletimmod';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Seviye sayısı, gürültü ve bant genişliğiyle Nyquist hızını ve Shannon sınırını anlatan konu; adımlar ve deney
// src/lib/kapasite.ts benzetiminden gelir.
export interface KapasiteTopic extends BaseTopic {
  readonly kind: 'kapasite';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Doktor, sunucu ve aradaki saldırganla gizlilik, bütünlük ve erişilebilirliği anlatan konu; adımlar ve deney
// src/lib/uclu.ts benzetiminden gelir.
export interface UcluTopic extends BaseTopic {
  readonly kind: 'uclu';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bir varlık, üç tehdit ve zafiyet senaryosu ve risk matrisiyle tehdit, zafiyet ve riski anlatan konu; adımlar ve deney
// src/lib/risk.ts benzetiminden gelir.
export interface RiskTopic extends BaseTopic {
  readonly kind: 'risk';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bir hesaba giriş ve uygulamaya istekle kimlik doğrulama ve yetkilendirmeyi anlatan konu; adımlar ve deney
// src/lib/kimlik.ts benzetiminden gelir.
export interface KimlikTopic extends BaseTopic {
  readonly kind: 'kimlik';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Aynı dosya ve üç kişiyle DAC, MAC, RBAC ve ABAC modellerini anlatan konu; adımlar ve deney
// src/lib/erisim.ts benzetiminden gelir.
export interface ErisimTopic extends BaseTopic {
  readonly kind: 'erisim';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sızan bir veritabanında dört saklama yoluyla parola saklamayı anlatan konu; adımlar ve deney
// src/lib/parola.ts benzetiminden gelir; değerler Web Crypto ile hesaplanır.
export interface ParolaTopic extends BaseTopic {
  readonly kind: 'parola';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// PUKÖ döngüsü ve ISO 27001 Ek A kontrolleriyle güvenlik standartlarını anlatan konu; adımlar ve deney
// src/lib/standart.ts benzetiminden gelir.
export interface StandartTopic extends BaseTopic {
  readonly kind: 'standart';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Uygulamaların donanıma işletim sistemi üzerinden ulaştığını anlatan konu; adımlar ve deney src/lib/isletim.ts
// benzetiminden gelir.
export interface IsletimTopic extends BaseTopic {
  readonly kind: 'isletim';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// İşlemcinin çekirdek ve kullanıcı kipini halkalar üzerinde anlatan konu; adımlar ve deney src/lib/kip.ts
// benzetiminden gelir.
export interface KipTopic extends BaseTopic {
  readonly kind: 'kip';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Aygıtların kesmelerini ve yoklamayı anlatan konu; adımlar ve deney src/lib/kesme.ts
// benzetiminden gelir.
export interface KesmeTopic extends BaseTopic {
  readonly kind: 'kesme';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Programın çekirdekten sistem çağrısıyla iş istemesini anlatan konu; adımlar ve deney src/lib/cagri.ts
// benzetiminden gelir.
export interface CagriTopic extends BaseTopic {
  readonly kind: 'cagri';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Monolitik çekirdek ile mikroçekirdeği karşılaştıran konu; adımlar ve deney src/lib/mimari.ts
// benzetiminden gelir.
export interface MimariTopic extends BaseTopic {
  readonly kind: 'mimari';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Güç düğmesinden giriş ekranına açılış zincirini ve Güvenli Önyüklemeyi anlatan konu; adımlar ve deney
// src/lib/onyukleme.ts benzetiminden gelir.
export interface OnyuklemeTopic extends BaseTopic {
  readonly kind: 'onyukleme';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Zafiyet taramasını ve kara, gri, beyaz kutu sızma testini karşılaştıran konu; adımlar ve deney
// src/lib/sizma.ts benzetiminden gelir.
export interface SizmaTopic extends BaseTopic {
  readonly kind: 'sizma';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// İsteği kapsam belgesine karşı izin, hedef, eylem ve saatle denetleyen konu; adımlar ve deney
// src/lib/kapsam.ts benzetiminden gelir.
export interface KapsamTopic extends BaseTopic {
  readonly kind: 'kapsam';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// PTES aşamalarını ve OWASP WSTG testlerini, atlanan aşamanın kaçırdığı bulgularla gösteren konu; adımlar ve deney
// src/lib/metodoloji.ts benzetiminden gelir.
export interface MetodolojiTopic extends BaseTopic {
  readonly kind: 'metodoloji';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Pasif ve aktif keşfi, hedefin kaydına düşen izle karşılaştıran konu; adımlar ve deney
// src/lib/pasif.ts benzetiminden gelir.
export interface PasifTopic extends BaseTopic {
  readonly kind: 'pasif';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bölge aktarımı, sözlükle deneme ve sertifika kayıtlarıyla DNS keşfini karşılaştıran konu; adımlar ve deney
// src/lib/dnskesif.ts benzetiminden gelir.
export interface DnsKesifTopic extends BaseTopic {
  readonly kind: 'dnskesif';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bir hedefin portlarını SYN, bağlantı ve UDP taramasıyla yoklayan ve duvarın etkisini gösteren konu; adımlar ve deney
// src/lib/porttarama.ts benzetiminden gelir.
export interface PortTaramaTopic extends BaseTopic {
  readonly kind: 'porttarama';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Açık portlardaki servisi ve sürümü port tablosu, karşılama satırı ve sondalarla bulan konu; adımlar ve deney
// src/lib/servissurum.ts benzetiminden gelir.
export interface ServisSurumTopic extends BaseTopic {
  readonly kind: 'servissurum';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Hedeflerin işletim sistemini TTL tahmini, aktif ve pasif parmak iziyle bulan konu; adımlar ve deney
// src/lib/istespit.ts benzetiminden gelir.
export interface IsTespitTopic extends BaseTopic {
  readonly kind: 'istespit';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Kimliksiz ve kimlikli zafiyet taramasını yanlış alarm, kaçan zafiyet ve güvenli kontrollerle gösteren konu; adımlar
// ve deney src/lib/zafiyettarama.ts benzetiminden gelir.
export interface ZafiyetTaramaTopic extends BaseTopic {
  readonly kind: 'zafiyettarama';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// CVE ve CVSS: sekiz ölçütten CVSS 3.1 temel puanı; ders adımları
// ve deney src/lib/cvss.ts hesabından gelir.
export interface CvssTopic extends BaseTopic {
  readonly kind: 'cvss';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// DNS çözümlemesi: kök, com ve yetkili sunucu, çözümleyicinin önbelleği ve TTL.
// Benzetim src/lib/dnscozum.ts'te, sahne DnsCozumSahnesi.
export interface DnsCozumTopic extends BaseTopic {
  readonly kind: 'dnscozum';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Süreç durumları: süreçler beş durum arasında geçer; adımlar src/lib/surec.ts'teki
// benzetimden gelir, kişi disk okumasını ve çekirdek sayısını değiştirir.
export interface SurecTopic extends BaseTopic {
  readonly kind: 'surec';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bağlam değiştirme: yazmaçlar PCB'ye kaydedilir ve sıradakinin PCB'sinden yüklenir; adımlar src/lib/baglam.ts'teki
// aşamalardan gelir, kişi geçişin nedenini ve geçilen görevi değiştirir.
export interface BaglamTopic extends BaseTopic {
  readonly kind: 'baglam';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// fork ve exec: kabuk komutu fork, exec ve wait ile çalıştırır; adımlar src/lib/forkexec.ts'teki
// aşamalardan gelir, kişi exec ve wait çağrılarını açıp kapatır.
export interface ForkExecTopic extends BaseTopic {
  readonly kind: 'forkexec';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// İş parçacıkları: bir resim iş parçacıkları ve çekirdekler arasında paylaştırılır; adımlar src/lib/parcacik.ts'teki
// benzetimden gelir, kişi iş parçacığı ve çekirdek sayısını değiştirir.
export interface ParcacikTopic extends BaseTopic {
  readonly kind: 'parcacik';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Süreçler arası iletişim: bir süreç ötekine boruyla ve paylaşılan bellekle veri gönderir; adımlar src/lib/ipc.ts'teki
// benzetimden gelir, kişi yöntemi ve veri boyutunu değiştirir.
export interface IpcTopic extends BaseTopic {
  readonly kind: 'ipc';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sinyaller: dosya kopyalayan sürece SIGINT, SIGTERM ve SIGKILL gönderilir; adımlar src/lib/sinyaller.ts'teki
// benzetimden gelir, kişi sinyali ve sürecin seçtiği eylemi değiştirir.
export interface SinyallerTopic extends BaseTopic {
  readonly kind: 'sinyaller';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Yarış durumu: iki iş parçacığı aynı sayacı artırır; sıralama ve kritik bölge korumasıyla sonuç değişir.
// Sahne ve deney src/lib/yaris.ts'teki benzetimden gelir.
export interface YarisTopic extends BaseTopic {
  readonly kind: 'yaris';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Kilit ve mutex: basit bayrak, dönen kilit ve mutex iki iş parçacığıyla karşılaştırılır.
// Sahne ve deney src/lib/mutex.ts'teki benzetimden gelir.
export interface MutexTopic extends BaseTopic {
  readonly kind: 'mutex';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Semafor: dört iş parçacığı bir bağlantı havuzunu paylaşır; başlangıç değeri ve signal hataları seçilir.
// Sahne ve deney src/lib/semafor.ts'teki benzetimden gelir.
export interface SemaforTopic extends BaseTopic {
  readonly kind: 'semafor';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Monitör: iki tüketici boş kuyrukta koşul değişkeniyle bekler; if ya da while, signal ya da broadcast seçilir.
// Sahne ve deney src/lib/monitor.ts'teki benzetimden gelir.
export interface MonitorTopic extends BaseTopic {
  readonly kind: 'monitor';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Üretici tüketici: sınırlı tampon ve üç semafor; tampon boyu, hızlı taraf ve wait sırası seçilir.
// Sahne ve deney src/lib/uretici.ts'teki benzetimden gelir.
export interface UreticiTopic extends BaseTopic {
  readonly kind: 'uretici';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Yemek yiyen filozoflar: beş filozof beş çatalı paylaşır; çatal alma yöntemi ve acıkma zamanı seçilir.
// Sahne ve deney src/lib/filozof.ts'teki benzetimden gelir.
export interface FilozofTopic extends BaseTopic {
  readonly kind: 'filozof';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Kilitlenme: kaynak atama grafiği ve dört Coffman koşulu; kırılan koşul ve P3'ün isteği seçilir.
// Sahne ve deney src/lib/kilitlenme.ts'teki benzetimden gelir.
export interface KilitTopic extends BaseTopic {
  readonly kind: 'kilitlenme';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bankacı algoritması: güvenlik denetimi ve istek kararı; gelen istek ve sistem seçilir.
// Sahne ve deney src/lib/bankaci.ts'teki benzetimden gelir.
export interface BankaciTopic extends BaseTopic {
  readonly kind: 'bankaci';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Planlama ölçütleri: aynı işler üç yöntemle çalışır ve beş ölçüt karşılaştırılır.
// Sahne ve oynatıcı CPU planlama ünitesinin ortak parçalarıdır.
export interface OlcutTopic extends BaseTopic {
  readonly kind: 'olcut';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// FCFS ve SJF: dört iş geliş sırasıyla, en kısa iş önce ve en kısa kalan süre önce çalışır.
// Sahne ve oynatıcı CPU planlama ünitesinin ortak parçalarıdır.
export interface SjfTopic extends BaseTopic {
  readonly kind: 'sjf';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Round robin: dört iş sırayla dilim alır; dilim uzunluğu ve geçiş bedeli değişir.
// Sahne ve oynatıcı CPU planlama ünitesinin ortak parçalarıdır.
export interface RrTopic extends BaseTopic {
  readonly kind: 'rr';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Öncelikli planlama: dört işin öncelikleri farklı; kesme ve yaşlanma değişir.
// Sahne ve oynatıcı CPU planlama ünitesinin ortak parçalarıdır.
export interface OncelikTopic extends BaseTopic {
  readonly kind: 'oncelik';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Çok düzeyli kuyruk: uzun bir toplu iş ve üç kısa iş iki kuyrukta çalışır.
// Sahne ve oynatıcı CPU planlama ünitesinin ortak parçalarıdır.
export interface KuyrukTopic extends BaseTopic {
  readonly kind: 'kuyruk';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Linux CFS: üç iş işlemciyi vruntime ve ağırlığa göre paylaşır.
// Sahne ve oynatıcı CPU planlama ünitesinin ortak parçalarıdır.
export interface CfsTopic extends BaseTopic {
  readonly kind: 'cfs';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Mantıksal ve fiziksel adres: MMU taban ve sınır yazmaçlarıyla çevirir.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface AdresTopic extends BaseTopic {
  readonly kind: 'adres';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bitişik bellek: dört istek üç boşluğa yerleşir.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface BitisikTopic extends BaseTopic {
  readonly kind: 'bitisik';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sayfalama: dört adres iki sayfa boyuyla çevrilir.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface SayfalamaTopic extends BaseTopic {
  readonly kind: 'sayfalama';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// TLB: on iki erişim küçük bir önbellekten geçer.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface TlbTopic extends BaseTopic {
  readonly kind: 'tlb';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Segmentasyon: iki süreç kesimlere erişir, kod paylaşılır.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface SegmentTopic extends BaseTopic {
  readonly kind: 'segment';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sanal bellek: sayfalar ilk kullanıldıklarında diskten gelir.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface SanalTopic extends BaseTopic {
  readonly kind: 'sanal';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sayfa değiştirme: FIFO, LRU ve OPT aynı diziyi çalıştırır.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface DegistirmeTopic extends BaseTopic {
  readonly kind: 'degistirme';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bellek koruması: taşan tampon, NX ve ASLR.
// Sahne ve oynatıcı bellek yönetimi ünitesinin ortak parçalarıdır.
export interface KorumaTopic extends BaseTopic {
  readonly kind: 'koruma';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Dosya ve dizin: yol bileşen bileşen çözülür; mutlak, göreli ve .. ile başlayan yollar.
// Sahne bellek yönetimi ünitesinin dört kutulu sahnesi, oynatıcı dosya sistemi ünitesinin ortak oynatıcısıdır.
export interface DizinTopic extends BaseTopic {
  readonly kind: 'dizin';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// inode ve bağlantılar: sert ve sembolik bağlantı, asıl adın taşınması ya da silinmesi.
// Sahne bellek yönetimi ünitesinin dört kutulu sahnesi, oynatıcı dosya sistemi ünitesinin ortak oynatıcısıdır.
export interface InodeTopic extends BaseTopic {
  readonly kind: 'inode';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Dosya izinleri: sahip, grup ve diğer sınıflarının r, w ve x bitleri; çekirdek tek bir sınıfa bakar.
// Sahne bellek yönetimi ünitesinin dört kutulu sahnesi, oynatıcı dosya sistemi ünitesinin ortak oynatıcısıdır.
export interface IzinTopic extends BaseTopic {
  readonly kind: 'izin';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Kullanıcılar ve ayrıcalıklar: gerçek ve etkin kullanıcı, setuid biti ve root.
// Sahne bellek yönetimi ünitesinin dört kutulu sahnesi, oynatıcı dosya sistemi ünitesinin ortak oynatıcısıdır.
export interface AyricalikTopic extends BaseTopic {
  readonly kind: 'ayricalik';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Disk planlama: aynı kuyruk FCFS, SSTF, SCAN, C-SCAN ve LOOK ile; toplam kafa hareketi.
// Sahne bellek yönetimi ünitesinin dört kutulu sahnesi ve kafa grafiği, oynatıcı dosya sistemi ünitesinin ortak oynatıcısıdır.
export interface DiskTopic extends BaseTopic {
  readonly kind: 'disk';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Günlüklü dosya sistemi: çökmede günlük yok, tam günlük ve sıralı metaveri günlüğü.
// Sahne bellek yönetimi ünitesinin dört kutulu sahnesi, oynatıcı dosya sistemi ünitesinin ortak oynatıcısıdır.
export interface GunlukTopic extends BaseTopic {
  readonly kind: 'gunluk';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sezar ve Vigenère şifreleriyle harf harf şifrelemeyi anlatan konu; adımlar ve deney
// src/lib/klasik.ts benzetiminden gelir.
export interface KlasikTopic extends BaseTopic {
  readonly kind: 'klasik';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// XOR ve tek kullanımlık şeridi anlatan konu; adımlar ve deney src/lib/xor.ts
// benzetiminden gelir.
export interface XorTopic extends BaseTopic {
  readonly kind: 'xor';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// LFSR ile akış şifrelerini anlatan konu; adımlar ve deney src/lib/akissifre.ts
// benzetiminden gelir.
export interface AkisSifreTopic extends BaseTopic {
  readonly kind: 'akissifre';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Feistel ağı ve DES'i anlatan konu; adımlar ve deney src/lib/feistel.ts
// benzetiminden gelir.
export interface FeistelTopic extends BaseTopic {
  readonly kind: 'feistel';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// AES'in katmanlarını ve farkın yayılmasını anlatan konu; adımlar ve deney src/lib/aes.ts
// benzetiminden gelir; AES gerçek algoritmayla hesaplanır.
export interface AesTopic extends BaseTopic {
  readonly kind: 'aes';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// ECB, CBC, CTR ve GCM kiplerini anlatan konu; adımlar ve deney src/lib/kipler.ts
// benzetiminden gelir.
export interface KiplerTopic extends BaseTopic {
  readonly kind: 'kipler';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Modüler aritmetiği anlatan konu; adımlar ve deney src/lib/moduler.ts
// benzetiminden gelir.
export interface ModulerTopic extends BaseTopic {
  readonly kind: 'moduler';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// RSA'yı anlatan konu; adımlar ve deney src/lib/rsa.ts benzetiminden
// gelir.
export interface RsaTopic extends BaseTopic {
  readonly kind: 'rsa';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Diffie-Hellman anahtar değişimini anlatan konu; adımlar ve deney
// src/lib/dh.ts benzetiminden gelir.
export interface DhTopic extends BaseTopic {
  readonly kind: 'dh';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Eliptik eğri kriptografisini anlatan konu; adımlar ve deney
// src/lib/egri.ts benzetiminden gelir.
export interface EgriTopic extends BaseTopic {
  readonly kind: 'egri';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Anahtar yönetimini ve ileri gizliliği anlatan konu; adımlar ve deney
// src/lib/yonetim.ts benzetiminden gelir.
export interface YonetimTopic extends BaseTopic {
  readonly kind: 'yonetim';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Hash fonksiyonlarını anlatan konu; adımlar ve deney src/lib/hash.ts
// benzetiminden gelir.
export interface HashTopic extends BaseTopic {
  readonly kind: 'hash';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// MAC ve HMAC'i anlatan konu; adımlar ve deney src/lib/hmac.ts
// benzetiminden gelir.
export interface HmacTopic extends BaseTopic {
  readonly kind: 'hmac';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Dijital imzayı anlatan konu; adımlar ve deney src/lib/imza.ts
// benzetiminden gelir.
export interface ImzaTopic extends BaseTopic {
  readonly kind: 'imza';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Doğum günü saldırısını anlatan konu; adımlar ve deney src/lib/dogum.ts
// benzetiminden gelir.
export interface DogumTopic extends BaseTopic {
  readonly kind: 'dogum';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sertifikaları ve PKI'yi anlatan konu; adımlar ve deney src/lib/pki.ts
// benzetiminden gelir.
export interface PkiTopic extends BaseTopic {
  readonly kind: 'pki';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// TLS el sıkışmasını anlatan konu; adımlar ve deney src/lib/tls.ts
// benzetiminden gelir.
export interface TlsTopic extends BaseTopic {
  readonly kind: 'tls';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// HTTPS'i ve SSL sıyırmayı anlatan konu; adımlar ve deney src/lib/https.ts
// benzetiminden gelir.
export interface HttpsTopic extends BaseTopic {
  readonly kind: 'https';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// SSH'ı ve araya giren saldırganı anlatan konu; adımlar ve deney src/lib/ssh.ts
// benzetiminden gelir.
export interface SshTopic extends BaseTopic {
  readonly kind: 'ssh';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// VPN'i ve IPsec'i anlatan konu; adımlar ve deney src/lib/ipsec.ts
// benzetiminden gelir.
export interface IpsecTopic extends BaseTopic {
  readonly kind: 'ipsec';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// PGP'yi ve S/MIME'yi anlatan konu; adımlar ve deney src/lib/pgp.ts
// benzetiminden gelir.
export interface PgpTopic extends BaseTopic {
  readonly kind: 'pgp';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Güvenlik duvarını anlatan konu; adımlar ve deney src/lib/duvar.ts
// benzetiminden gelir.
export interface DuvarTopic extends BaseTopic {
  readonly kind: 'duvar';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Durum tutan güvenlik duvarını anlatan konu; adımlar ve deney src/lib/durum.ts
// benzetiminden gelir.
export interface DurumTopic extends BaseTopic {
  readonly kind: 'durum';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// IDS'i ve IPS'i anlatan konu; adımlar ve deney src/lib/ids.ts
// benzetiminden gelir.
export interface IdsTopic extends BaseTopic {
  readonly kind: 'ids';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// DMZ'yi ve ağ bölümlemeyi anlatan konu; adımlar ve deney src/lib/dmz.ts
// benzetiminden gelir.
export interface DmzTopic extends BaseTopic {
  readonly kind: 'dmz';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Kablosuz güvenliği, WPA2'yi ve WPA3'ü anlatan konu; adımlar ve deney src/lib/wpa.ts
// benzetiminden gelir.
export interface WpaTopic extends BaseTopic {
  readonly kind: 'wpa';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// ARP zehirlemeyi anlatan konu; adımlar ve deney src/lib/arpzehir.ts
// benzetiminden gelir.
export interface ArpZehirTopic extends BaseTopic {
  readonly kind: 'arpzehir';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Hizmet engellemeyi anlatan konu; adımlar ve deney src/lib/dos.ts
// benzetiminden gelir.
export interface DosTopic extends BaseTopic {
  readonly kind: 'dos';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Zararlı yazılım türlerini anlatan konu; adımlar ve deney src/lib/zararli.ts
// benzetiminden gelir.
export interface ZararliTopic extends BaseTopic {
  readonly kind: 'zararli';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Fidye yazılımını anlatan konu; adımlar ve deney src/lib/fidye.ts
// benzetiminden gelir.
export interface FidyeTopic extends BaseTopic {
  readonly kind: 'fidye';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sosyal mühendislik ve oltalamayı anlatan konu; adımlar ve deney src/lib/oltalama.ts
// benzetiminden gelir.
export interface OltalamaTopic extends BaseTopic {
  readonly kind: 'oltalama';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Tampon taşmasını anlatan konu; adımlar ve deney src/lib/tasma.ts
// benzetiminden gelir.
export interface TasmaTopic extends BaseTopic {
  readonly kind: 'tasma';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Web zafiyetlerini, XSS'i ve SQL injection'ı anlatan konu; adımlar ve deney src/lib/webzafiyet.ts
// benzetiminden gelir.
export interface WebZafiyetTopic extends BaseTopic {
  readonly kind: 'webzafiyet';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Olay müdahalesini anlatan konu; adımlar ve deney src/lib/olay.ts
// benzetiminden gelir.
export interface OlayTopic extends BaseTopic {
  readonly kind: 'olay';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Sömürü kavramlarını anlatan konu; adımlar ve deney src/lib/somuru.ts
// benzetiminden gelir.
export interface SomuruTopic extends BaseTopic {
  readonly kind: 'somuru';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Parola saldırılarını anlatan konu; adımlar ve deney src/lib/parolasaldiri.ts
// benzetiminden gelir.
export interface ParolaSaldiriTopic extends BaseTopic {
  readonly kind: 'parolasaldiri';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Web uygulama testini anlatan konu; adımlar ve deney src/lib/webtest.ts
// benzetiminden gelir.
export interface WebTestTopic extends BaseTopic {
  readonly kind: 'webtest';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Ortadaki adam testini anlatan konu; adımlar ve deney src/lib/ortaadam.ts
// benzetiminden gelir.
export interface OrtaAdamTopic extends BaseTopic {
  readonly kind: 'ortaadam';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Ağ servislerine saldırıları anlatan konu; adımlar ve deney src/lib/servissaldiri.ts
// benzetiminden gelir.
export interface ServisSaldiriTopic extends BaseTopic {
  readonly kind: 'servissaldiri';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Bulgu yazımını anlatan konu; adımlar ve deney src/lib/bulgu.ts
// benzetiminden gelir.
export interface BulguTopic extends BaseTopic {
  readonly kind: 'bulgu';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Risk derecelendirmeyi anlatan konu; adımlar ve deney src/lib/derece.ts
// benzetiminden gelir.
export interface DereceTopic extends BaseTopic {
  readonly kind: 'derece';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

// Rapor yapısını anlatan konu; adımlar ve deney src/lib/rapor.ts
// benzetiminden gelir.
export interface RaporTopic extends BaseTopic {
  readonly kind: 'rapor';
  readonly timeline: Timeline;
  readonly frames?: undefined;
}

export type NetworkTopic =
  | SceneTopic
  | ComputedTopic
  | SequenceTopic
  | StackTopic
  | MappingTopic
  | CollisionTopic
  | VlanTopic
  | StpTopic
  | CsmacaTopic
  | BgpTopic
  | GecisTopic
  | CoklamaTopic
  | HaberlesmeTopic
  | AnalogTopic
  | BantTopic
  | AgTurleriTopic
  | TopolojiTopic
  | DagitimTopic
  | AnahtarlamaTopic
  | GecikmeTopic
  | InternetTopic
  | OrtamTopic
  | SeriTopic
  | SenkronTopic
  | ModulasyonTopic
  | IletimModTopic
  | KapasiteTopic
  | UcluTopic
  | RiskTopic
  | KimlikTopic
  | ErisimTopic
  | ParolaTopic
  | StandartTopic
  | IsletimTopic
  | KipTopic
  | KesmeTopic
  | CagriTopic
  | MimariTopic
  | OnyuklemeTopic
  | SizmaTopic
  | KapsamTopic
  | MetodolojiTopic
  | PasifTopic
  | DnsKesifTopic
  | PortTaramaTopic
  | ServisSurumTopic
  | IsTespitTopic
  | ZafiyetTaramaTopic
  | CvssTopic
  | DnsCozumTopic
  | SurecTopic
  | BaglamTopic
  | ForkExecTopic
  | ParcacikTopic
  | IpcTopic
  | SinyallerTopic
  | YarisTopic
  | MutexTopic
  | SemaforTopic
  | MonitorTopic
  | UreticiTopic
  | FilozofTopic
  | KilitTopic
  | BankaciTopic
  | OlcutTopic
  | SjfTopic
  | RrTopic
  | OncelikTopic
  | KuyrukTopic
  | CfsTopic
  | AdresTopic
  | BitisikTopic
  | SayfalamaTopic
  | TlbTopic
  | SegmentTopic
  | SanalTopic
  | DegistirmeTopic
  | KorumaTopic
  | DizinTopic
  | InodeTopic
  | IzinTopic
  | AyricalikTopic
  | DiskTopic
  | GunlukTopic
  | KlasikTopic
  | XorTopic
  | AkisSifreTopic
  | FeistelTopic
  | AesTopic
  | KiplerTopic
  | ModulerTopic
  | RsaTopic
  | DhTopic
  | EgriTopic
  | YonetimTopic
  | HashTopic
  | HmacTopic
  | ImzaTopic
  | DogumTopic
  | PkiTopic
  | TlsTopic
  | HttpsTopic
  | SshTopic
  | IpsecTopic
  | PgpTopic
  | DuvarTopic
  | DurumTopic
  | IdsTopic
  | DmzTopic
  | WpaTopic
  | ArpZehirTopic
  | DosTopic
  | ZararliTopic
  | FidyeTopic
  | OltalamaTopic
  | TasmaTopic
  | WebZafiyetTopic
  | OlayTopic
  | SomuruTopic
  | ParolaSaldiriTopic
  | WebTestTopic
  | OrtaAdamTopic
  | ServisSaldiriTopic
  | BulguTopic
  | DereceTopic
  | RaporTopic;

export const defineTopic = <T extends NetworkTopic>(topic: T): T => topic;
