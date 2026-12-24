// Automated accessibility checks (WCAG 2.1 A/AA) with axe-core + Playwright.
// devDependencies: @playwright/test @axe-core/playwright
// Catches ~30–50% of issues automatically; still do keyboard + screen-reader spot checks for key flows.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Add each new screen here.
const PAGES = ['/login'];

for (const path of PAGES) {
  test(`a11y: ${path} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const summary = results.violations.map(
      (v) => `${v.impact}: ${v.id} — ${v.help} (${v.nodes.length} nodes)`,
    );
    expect(summary, summary.join('\n')).toEqual([]);
  });
}
