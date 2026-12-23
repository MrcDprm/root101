// Tanıtım turu: konu sayfasına ilk kez gelen kişiye bölgeleri sırayla gösterir.
// Hedef bölgenin çevresi karartılır, yanında kısa bir açıklama kartı açılır. Tur bir kez gösterilir;
// üstteki yardım düğmesiyle yeniden başlatılır. Görüldüğü bilgisi yalnızca bu tarayıcıda tutulur.

export const SEEN_KEY = 'root101-tur';

export interface TourStep {
  // Masaüstünde ve dar ekranda gösterilecek bölgeler; ilk görünen kullanılır.
  readonly targets: readonly string[];
  readonly title: string;
  readonly text: string;
}

// Hedef bölgeler iki dilde aynı, yazılar ayrıdır.
const TARGETS: readonly (readonly string[])[] = [['.konu-agaci', '.agac-ac'], ['.ekran-sahne'], ['.adim-seridi', '.adim-karti .adim-cubugu'], ['.adim-karti'], ['.sekme-karti', '.sekmeler']];
export const tourTexts = {
  tr: {
    skip: 'Turu geç',
    back: 'Geri',
    next: 'İleri',
    finish: 'Bitir',
    steps: [
      { title: 'Konular', text: 'Bütün konular ünite ünite burada. Birine tıklayıp istediğin konuya geçebilirsin.' },
      { title: 'Sahne', text: 'Konu burada adım adım canlanır. Cihazlara, oklara ya da başlık alanlarına tıklarsan ne olduklarını sağdaki kart anlatır.' },
      { title: 'Adımlar', text: 'Numaralara tıklayarak istediğin adıma gidebilirsin. Oynat düğmesi bütün adımları sırayla oynatır.' },
      { title: 'Adım kartı', text: 'O adımda ne olduğunu burada okursun. Geri ve Sıradaki düğmeleriyle ilerlersin; klavyede sol ve sağ ok tuşları da çalışır.' },
      { title: 'Sekmeler', text: 'Kendin dene ile kendi değerlerini girip adımları yeniden hesaplatırsın. Çözümlü soru ve Kendini sına konuyu pekiştirir. Wireshark ve terminal sekmeleri gerçek araçların çıktısını gösterir.' },
    ],
  },
  en: {
    skip: 'Skip the tour',
    back: 'Back',
    next: 'Next',
    finish: 'Finish',
    steps: [
      { title: 'Topics', text: 'All topics are here, unit by unit. Click one to go to it.' },
      { title: 'Scene', text: 'The topic comes alive here step by step. Click a device, an arrow or a header field and the card on the right says what it is.' },
      { title: 'Steps', text: 'Click a number to go to any step. The play button plays all the steps in order.' },
      { title: 'Step card', text: 'Read here what happens in the current step. Move with the buttons under the text; the left and right arrow keys work too.' },
      { title: 'Tabs', text: 'In Try it you enter your own values and the steps are computed again. The worked question and Test yourself help you review the topic. The Wireshark and terminal tabs show the output of real tools.' },
    ],
  },
} as const;
export type TourLang = keyof typeof tourTexts;
export const tourOf = (lang: TourLang): readonly TourStep[] => tourTexts[lang].steps.map((s, i) => ({ ...s, targets: TARGETS[i] ?? [] }));
// Sayfanın dili html etiketinden okunur.
const pageLang = (): TourLang => (document.documentElement.lang === 'en' ? 'en' : 'tr');

const visible = (el: Element | null): el is HTMLElement => {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

export const targetOf = (step: TourStep): HTMLElement | null =>
  step.targets.map((s) => document.querySelector(s)).find(visible) ?? null;

const seen = (): boolean => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    // Depolama kapalıysa tur her girişte açılmasın.
    return true;
  }
};

const markSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Depolama kapalı; yapılacak bir şey yok.
  }
};

// Kart hedefin sağına, sığmazsa altına ya da üstüne konur; her durumda ekranın içinde kalır.
function place(card: HTMLElement, rect: DOMRect) {
  const gap = 14;
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left: number;
  let top: number;
  if (rect.right + gap + w <= vw - 8) {
    left = rect.right + gap;
    top = rect.top;
  } else if (rect.left - gap - w >= 8) {
    left = rect.left - gap - w;
    top = rect.top;
  } else if (rect.bottom + gap + h <= vh - 8) {
    left = rect.left;
    top = rect.bottom + gap;
  } else {
    left = rect.left;
    top = rect.top - gap - h;
  }
  card.style.left = `${Math.max(8, Math.min(left, vw - w - 8))}px`;
  card.style.top = `${Math.max(8, Math.min(top, vh - h - 8))}px`;
}

export function startTour(opener?: HTMLElement | null) {
  if (document.querySelector('.tur')) return;
  const words = tourTexts[pageLang()];
  const tour = tourOf(pageLang());
  const root = document.createElement('div');
  root.className = 'tur';
  const hole = document.createElement('div');
  hole.className = 'tur-delik';
  // Deliğin çevresi dört yarı saydam perdeyle karartılır: üst, alt, sol ve sağ.
  const curtains = Array.from({ length: 4 }, () => {
    const c = document.createElement('div');
    c.className = 'tur-perde';
    return c;
  });
  const card = document.createElement('div');
  card.className = 'tur-karti';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'tur-baslik');
  card.setAttribute('aria-describedby', 'tur-metin');
  const counter = document.createElement('p');
  counter.className = 'tur-sayac';
  const title = document.createElement('h2');
  title.id = 'tur-baslik';
  const text = document.createElement('p');
  text.id = 'tur-metin';
  const row = document.createElement('div');
  row.className = 'tur-dugmeler';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'tur-gec';
  skip.textContent = words.skip;
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = words.back;
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'tur-ileri';
  row.append(skip, back, next);
  card.append(counter, title, text, row);
  root.append(...curtains, hole, card);
  document.body.append(root);

  let index = 0;
  const show = () => {
    const step = tour[index] as TourStep;
    const target = targetOf(step);
    counter.textContent = `${index + 1} / ${tour.length}`;
    // Metinler sabittir, kullanıcı verisi değildir; yine de HTML olarak değil düz metin olarak yazılır.
    title.textContent = step.title;
    text.textContent = step.text;
    back.disabled = index === 0;
    next.textContent = index === tour.length - 1 ? words.finish : words.next;
    const rect = target?.getBoundingClientRect() ?? new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 0, 0);
    const pad = 6;
    const l = rect.left - pad;
    const tp = rect.top - pad;
    const w = rect.width + 2 * pad;
    const h = rect.height + 2 * pad;
    hole.style.left = `${l}px`;
    hole.style.top = `${tp}px`;
    hole.style.width = `${w}px`;
    hole.style.height = `${h}px`;
    const [top, bottom, left, right] = curtains as [HTMLDivElement, HTMLDivElement, HTMLDivElement, HTMLDivElement];
    Object.assign(top.style, { left: '0', top: '0', width: '100vw', height: `${Math.max(0, tp)}px` });
    Object.assign(bottom.style, { left: '0', top: `${tp + h}px`, width: '100vw', height: `calc(100vh - ${tp + h}px)` });
    Object.assign(left.style, { left: '0', top: `${tp}px`, width: `${Math.max(0, l)}px`, height: `${h}px` });
    Object.assign(right.style, { left: `${l + w}px`, top: `${tp}px`, width: `calc(100vw - ${l + w}px)`, height: `${h}px` });
    place(card, rect);
    next.focus();
  };
  const close = () => {
    markSeen();
    root.remove();
    window.removeEventListener('resize', show);
    (opener ?? (document.querySelector('.oynatici') as HTMLElement | null))?.focus();
  };
  skip.addEventListener('click', close);
  back.addEventListener('click', () => {
    index = Math.max(0, index - 1);
    show();
  });
  next.addEventListener('click', () => {
    if (index === tour.length - 1) close();
    else {
      index += 1;
      show();
    }
  });
  // Escape turu kapatır, Tab kartın düğmeleri arasında döner.
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const buttons = [skip, back, next].filter((b) => !b.disabled);
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    const step = e.shiftKey ? -1 : 1;
    buttons[(i + step + buttons.length) % buttons.length]?.focus();
  });
  window.addEventListener('resize', show);
  show();
}

export function setupTour() {
  const help = document.querySelector<HTMLButtonElement>('.tur-ac');
  help?.addEventListener('click', () => startTour(help));
  // Oynatıcı yüklendikten sonra başlar ki bölgeler yerine otursun.
  if (!seen()) window.setTimeout(() => startTour(help), 400);
}
