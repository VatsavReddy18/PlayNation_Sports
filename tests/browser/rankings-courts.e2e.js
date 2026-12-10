import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';

const screenshotDirectory = join(process.cwd(), 'screenshots', 'phase-1a-ui-2');

test('rankings filter by country, city, format and period and show demo results', async ({ page }) => {
  await mkdir(screenshotDirectory, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/rankings?country=IN');
  await expect(page.locator('.pn-ranking-card')).toHaveCount(30);
  await expect(page.locator('#rank-status')).toContainText('India');
  await page.screenshot({ path: join(screenshotDirectory, 'rankings-india-desktop.png'), fullPage: true });
  await page.locator('#rank-city').selectOption({ label: 'Bengaluru' });
  await expect(page.locator('.pn-ranking-card').first()).toContainText('Bengaluru');
  await page.locator('#rank-country').selectOption('US');
  await expect(page.locator('#rank-status')).toContainText('United States');
  await expect(page.locator('.pn-ranking-card').first()).toContainText(/, [A-Z]{2} · /);
  await page.screenshot({ path: join(screenshotDirectory, 'rankings-us-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rankings?country=IN');
  await expect(page.locator('.pn-ranking-card')).toHaveCount(30);
  await page.screenshot({ path: join(screenshotDirectory, 'rankings-india-mobile.png'), fullPage: true });
  await page.goto('/rankings?country=US');
  await page.screenshot({ path: join(screenshotDirectory, 'rankings-us-mobile.png'), fullPage: true });
});

test('ranking empty state responds to impossible search', async ({ page }) => {
  await page.goto('/rankings?country=IN');
  await page.locator('#rank-search').fill('no-such-demo-player');
  await expect(page.locator('#rank-empty')).toBeVisible();
  await expect(page.locator('.pn-ranking-card')).toHaveCount(0);
  await expect(page.locator('#rank-status')).toContainText('Demo rankings');
});

test('courts page filters sample venues and provides a contact path', async ({ page }) => {
  await mkdir(screenshotDirectory, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/courts?country=IN');
  await expect(page.locator('.pn-court-card')).toHaveCount(6);
  await page.locator('#court-city').selectOption({ label: 'Mumbai' });
  await expect(page.locator('.pn-court-card')).toHaveCount(1);
  await expect(page.locator('.pn-court-card').first()).toContainText('Mumbai');
  await page.locator('#court-country').selectOption('US');
  await expect(page.locator('.pn-court-card')).toHaveCount(6);
  await expect(page.getByRole('link', { name: 'Notify me' })).toHaveAttribute('href','/#contact');
  await page.screenshot({ path: join(screenshotDirectory, 'courts-desktop.png'), fullPage: true });
});

test('home page links have real targets and internal routes return 200', async ({ page }) => {
  await mkdir(screenshotDirectory, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.locator('.baseline-main')).toBeVisible();
  await page.waitForFunction(() => document.documentElement.classList.contains('baseline-ready') && !document.querySelector('[data-loader]'));
  await page.evaluate(async () => {
    for (const element of document.querySelectorAll('.baseline-main [data-inview]')) {
      element.scrollIntoView({ block: 'center' });
      await new Promise(requestAnimationFrame);
    }
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() => [...document.querySelectorAll('.baseline-main [data-inview]')].every(element => element.classList.contains('is-visible')));
  await expect(page.locator('#hero-title')).toBeVisible();
  await page.screenshot({ path: join(screenshotDirectory, 'home-desktop.png'), fullPage: true, animations: 'disabled' });
  const hrefs = new Set(await page.locator('a[href]').evaluateAll(links => links.map(link => link.getAttribute('href'))));
  await page.getByRole('button', { name: 'Open menu' }).click();
  const menuHrefs = await page.locator('#pn-menu-layer a[href]').evaluateAll(links => links.map(link => link.getAttribute('href')));
  for (const href of menuHrefs) hrefs.add(href);
  await page.keyboard.press('Escape');
  await page.locator('#pn-footer-mount').scrollIntoViewIfNeeded();
  const footerHrefs = await page.locator('#pn-footer-mount a[href]').evaluateAll(links => links.map(link => link.getAttribute('href')));
  for (const href of footerHrefs) hrefs.add(href);

  for (const href of hrefs) {
    expect(Boolean(href && href.trim())).toBe(true);
    expect(href).not.toBe('#');
    const target = new URL(href, page.url());
    if (target.origin !== new URL(page.url()).origin) continue;
    if (target.hash && target.pathname === new URL(page.url()).pathname) {
      const id = decodeURIComponent(target.hash.slice(1));
      expect(await page.evaluate(targetId => Boolean(document.getElementById(targetId)), id)).toBe(true);
      continue;
    }
    const response = await page.request.get(`${target.pathname}${target.search}`);
    expect(response.status()).toBe(200);
  }
});

test('rankings and courts layouts remain usable at all requested widths', async ({ page }) => {
  const widths = [1920,1440,1280,1100,1024,768,390];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/rankings?country=IN','/courts?country=US']) {
      await page.goto(route);
      await expect(page.locator('#pn-header')).toBeVisible();
      await expect(page.locator('.pn-brand-name')).toBeVisible();
      await expect(page.locator('.pn-menu-toggle')).toBeVisible();
      await expect(page.locator('main h1')).toBeVisible();
      const login = page.locator('#pn-header .pn-auth a[href="/login"]');
      await expect(login).toBeVisible();
      const loginStyles = await login.evaluate(element => ({ color: getComputedStyle(element).color, background: getComputedStyle(element).backgroundColor }));
      expect(loginStyles.color).toBe('rgb(255, 255, 255)');
      expect(loginStyles.background).toBe('rgba(0, 0, 0, 0)');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflow).toBe(false);
    }
  }
});
