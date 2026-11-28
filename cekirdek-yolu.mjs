import { fileURLToPath } from 'node:url';

// Çekirdek npm'e derlenmiş haliyle, dist klasöründen yayınlanır. Bu repoda ise site ve testler
// çekirdeğin kaynağını okur: değişiklik derleme beklemeden görünür.
const src = (file) => fileURLToPath(new URL(`./packages/cekirdek/src/${file}`, import.meta.url));

export const coreAliases = [
  { find: /^@root101\/cekirdek\/react$/, replacement: src('react.ts') },
  { find: /^@root101\/cekirdek$/, replacement: src('index.ts') },
];
