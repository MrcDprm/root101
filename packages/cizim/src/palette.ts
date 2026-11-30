// Bütün nesnelerin dış çizgisi.
export const INK = '#26303a';
export const SHADOW = 'rgba(38, 48, 58, 0.13)';

// Kutu tonları: üst, ön, yan. Işık sol üstten gelir; üst en açık, yan en koyu.
export type Tones = readonly [top: string, front: string, side: string];

export const TONES = {
  desk: ['#e6ebef', '#cdd5dc', '#b8c2cb'],
  switch: ['#76828e', '#5c6773', '#47515b'],
  // Eski hub'lar bej kasalıydı; switch'ten ilk bakışta ayrılsın.
  hub: ['#d9cfb4', '#bfb393', '#a49877'],
  router: ['#fbfcfd', '#e5e9ed', '#cdd4da'],
  server: ['#66717c', '#4f5a64', '#3b444d'],
  laptop: ['#e4e8ec', '#c9d0d7', '#b2bbc4'],
  plug: ['#f2f5f7', '#dfe5ea', '#c9d1d8'],
  notebook: ['#f4f6f8', '#33476a', '#2a3b58'],
} as const satisfies Record<string, Tones>;

// Anlamı sabit renkler.
export const SIGNAL = {
  request: '#f2b134',
  reply: '#43b86a',
  dropped: '#d9534f',
  ledOn: '#3fcf68',
  ledOff: '#24412d',
  ledBlink: '#7dff9c',
  power: '#5fb2ff',
} as const;

export const CABLE = {
  blue: '#3d7fd1',
  yellow: '#e8b33c',
  green: '#4caf6a',
  gray: '#a3adb7',
} as const;

export type CableColor = keyof typeof CABLE;
