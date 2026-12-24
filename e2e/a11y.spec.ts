// Automated accessibility checks (WCAG 2.1 A and AA) with axe-core and Playwright.
// They catch only part of the problems. Check the main paths by keyboard and screen reader too.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { logInAs, useFakeApi } from './fake-api';

async function expectNoViolations(page: Page) {
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const summary = results.violations.map(
    (v) => `${v.impact}: ${v.id}, ${v.help} (${v.nodes.length} nodes)`,
  );
  expect(summary, summary.join('\n')).toEqual([]);
}

test.beforeEach(({ page }) => useFakeApi(page));

for (const path of ['/login', '/forgot-password', '/reset-password']) {
  test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoViolations(page);
  });
}

// Add each new screen here, with its main heading.
const PAGES = [
  ['/tickets', 'Tickets'],
  ['/tickets/new', 'Create ticket'],
  ['/tickets/import', 'Import tickets'],
  ['/tickets/1', 'Ticket 100000001'],
  ['/tickets/4', 'Ticket 100000004'],
  ['/tickets/6', 'Ticket 100000006'],
  ['/tickets/7', 'Ticket 100000007'],
  ['/summary', 'Summary'],
  ['/password', 'Change password'],
  ['/users', 'Users'],
  ['/users/new', 'Create user'],
  ['/users/8', 'priya'],
  ['/nowhere', 'Page not found'],
] as const;

for (const [path, heading] of PAGES) {
  test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
    await logInAs(page, 'admin');
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expectNoViolations(page);
  });

  test(`${path} does not scroll sideways on a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await logInAs(page, 'admin');
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
