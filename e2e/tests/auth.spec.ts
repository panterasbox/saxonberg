import { test, expect } from '@playwright/test';

/**
 * The un-authenticated path. Overrides the default authed storageState
 * with an empty one, so this runs as a fresh visitor.
 */
test.use({ storageState: { cookies: [], origins: [] } });

test('an unauthenticated visitor sees the front page', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('start-screen')).toBeVisible();
  await expect(page.getByText('Continue with Google')).toBeVisible();
  // ⚠ The guest terms are load-bearing copy: a guest keeps nothing and
  // there is no conversion path, so nothing here may imply otherwise.
  await expect(page.getByTestId('guest-warning')).toHaveText(
    'A guest keeps nothing, and nobody can find them.',
  );
  // The alpha line replaces the old "kept" claim (front-page W7).
  await expect(page.getByTestId('alpha-line')).toHaveText(
    'Saxonberg is in alpha. Your characters and what they own may not carry over to beta.',
  );
  await expect(page.getByTestId('footer-terms')).toHaveText('Terms of use');
  await expect(page.getByTestId('footer-privacy')).toHaveText('Privacy');
});
