import { test, expect } from '@playwright/test';

test('host scoring persists and synchronizes to a read-only viewer by region', async ({ page, browser }) => {
  await page.goto('/login?role=host');
  await page.locator('#login-email').fill('playwright-host@example.com');
  await page.locator('#login-password').fill('phase08-host-pass');
  await page.locator('#login-submit').click();
  await page.waitForURL('**/host');
  await page.goto('/live');
  await expect(page.locator('#live-title')).toHaveText('India Live Match Centre');
  await expect(page.locator('#sb-team-a')).toHaveText('Bengaluru Team A');
  await expect(page.locator('#sb-score-a')).toHaveText('7');
  await expect(page.locator('[data-side="a"][data-delta="1"]')).toBeVisible();

  const viewerContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const viewer = await viewerContext.newPage();
  await viewer.goto('/live');
  await expect(viewer.locator('#sb-score-a')).toHaveText('7');
  await expect(viewer.locator('[data-side]:visible')).toHaveCount(0);
  const unauthorized = await viewer.evaluate(async () => {
    const response = await fetch('/api/v1/live/matches/pw-in-match/score', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ side: 'a', delta: 1 })
    });
    return response.status;
  });
  expect(unauthorized).toBe(401);

  await page.locator('[data-side="a"][data-delta="1"]').click();
  await expect(page.locator('#sb-score-a')).toHaveText('8');
  await expect(viewer.locator('#sb-score-a')).toHaveText('8', { timeout: 6500 });
  await page.reload();
  await expect(page.locator('#sb-score-a')).toHaveText('8');

  page.on('dialog', dialog => dialog.accept());
  await page.locator('[data-reset-side="a"]').click();
  await expect(page.locator('#sb-score-a')).toHaveText('0');
  await page.locator('[data-side="a"][data-delta="-1"]').click();
  await expect(page.locator('#sb-score-a')).toHaveText('0');

  await viewer.locator('#live-country').selectOption('US');
  await expect(viewer.locator('#live-title')).toHaveText('United States Live Match Centre');
  await expect(viewer.locator('#sb-team-a')).toHaveText('New York Team A');
  await expect(viewer.locator('#sb-score-a')).toHaveText('7');
  await viewerContext.close();
});

test('courts page loads its local WebP images and preserves country and city filters', async ({ page }) => {
  const imageFailures = [];
  page.on('response', response => { if (response.url().includes('court-') && !response.ok()) imageFailures.push(`${response.status()} ${response.url()}`); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('playnation-region', JSON.stringify({ country: 'US' })));
  await page.goto('/courts');
  await expect(page.locator('#court-country')).toHaveValue('US');
  await expect(page.locator('.pn-court-card')).toHaveCount(6);
  await expect(page.locator('.pn-court-photo').first()).toBeVisible();
  await expect(page.locator('.pn-court-photo').first()).toHaveJSProperty('naturalWidth', 1200);
  await expect(page.locator('.pn-court-card').first()).toContainText('Booking Preview · Coming Soon');
  await page.locator('#court-country').selectOption('IN');
  await expect(page.locator('.pn-court-card').first()).toContainText('India');
  await page.locator('#court-country').selectOption('US');
  await expect(page.locator('.pn-court-card').first()).toContainText('United States');
  await page.locator('#court-city').selectOption('New York');
  await expect(page.locator('.pn-court-card')).toHaveCount(1);
  expect(imageFailures).toEqual([]);
});
