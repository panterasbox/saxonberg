/**
 * Pre-bootstrap entry for `lint:mixin-shadows` — the same door as
 * `composition-census-preload.js`: register the call-security loader hook,
 * THEN import the census, so every mud module it loads is stamped (an ESM
 * `import` hoists above a `register()` in the body). Plain JS because
 * `module.register()` only accepts a JS module URL.
 */

import { register } from 'node:module';
// Every shipped class is read, the test-only packs' included (the Terminus
// fixtures compose mixins too) — the same set the gate's own test reads.
process.env.SAXONBERG_TEST_WORLD ??= '1';
if (!process.env.VITEST) {
  register('../src/services/loader/loader-hook.js', import.meta.url);
}

const { runGate } = await import('./check-mixin-shadows.ts');
await runGate();
