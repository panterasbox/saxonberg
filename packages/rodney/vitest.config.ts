import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Rodney's own tests — the pure folds of the broadcast feed (what a frame
 * does to the overlay's state) and the panels' `when` table. jsdom, because
 * the show's modules read `window.location` for `?mock` and `?pin`.
 * `virtual:repo-stats` (the dev server's count of the checkout) is a fixed
 * zero here: no test reads it, and counting the repository is not a test.
 */
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'rodney-repo-stats-test',
      resolveId: (source) => (source === 'virtual:repo-stats' ? '\0virtual:repo-stats' : undefined),
      load: (id) =>
        id === '\0virtual:repo-stats'
          ? 'export default { packs: 0, subsystems: 0, slates: 0, linesOfTypeScript: 0, testFiles: 0, countedAt: 0 };'
          : undefined,
    },
  ],
  test: {
    environment: 'jsdom',
    include: ['src/**/__tests__/**/*.test.ts?(x)'],
  },
});
