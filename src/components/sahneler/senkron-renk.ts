import { THREAD_COLOR } from './ParcacikSahnesi.tsx';

// Senkronizasyon ünitesindeki iş parçacığı renkleri. İlk üçü İş parçacıkları konusundakiyle aynıdır. Dördüncüsü yeşil
// değil mürdüm rengidir, çünkü bu ünitede yeşil başarı demektir.
export const SYNC_COLOR = [THREAD_COLOR[0], THREAD_COLOR[1], THREAD_COLOR[2], { line: '#a3366e', fill: '#f6e0eb' }] as const;

// Bekleyen ve boşa dönen adımın hücresi: iş parçacıklarının renkleriyle karışmasın diye renksiz, kesik çerçeveli gri.
export const WAIT_CELL = { fill: '#e6e4df', line: '#4a4f57', dash: '3 2' } as const;
