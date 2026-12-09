import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const widths = [1920, 1440, 1280, 1100, 1024, 768, 390];
const shots = resolve('artifacts/phase-0.8-browser');

async function checkHeader(page, width, signedIn = false) {
  const header = page.locator('#pn-header');
  await expect(header).toBeVisible();
  await expect(header.locator('.pn-brand-name')).toBeVisible();
  if (signedIn) await expect(header.locator('.pn-profile-toggle')).toBeVisible();
  else {
    await expect(header.getByRole('link', { name: 'Login', exact: true })).toBeVisible();
    await expect(header.getByRole('link', { name: 'Sign Up', exact: true })).toBeVisible();
  }
  await expect(header.getByRole('link', { name: 'Book a Visit' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Open menu' })).toBeVisible();
  const nav = header.locator('.pn-desktop-nav');
  if (width >= 1024) {
    await expect(nav).toBeVisible();
    for (const name of ['Discover', 'Tournaments', 'Live Scoring', 'Rankings', 'Dashboard']) {
      await expect(nav.getByRole('link', { name })).toBeVisible();
    }
  } else await expect(nav).toBeHidden();

  const metrics = await header.evaluate(element => {
    const rgb = value => value.match(/[\d.]+/g)?.slice(0, 3).map(Number) || [0, 0, 0];
    const luminance = value => {
      const [r, g, b] = rgb(value).map(channel => {
        channel /= 255;
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
      });
      return .2126 * r + .7152 * g + .0722 * b;
    };
    const ratio = (foreground, background) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + .05) / (values[1] + .05);
    };
    const headerBackground = getComputedStyle(element).backgroundColor;
    const textItems = [
      element.querySelector('.pn-brand-name'),
      element.querySelector('.pn-desktop-nav a'),
      element.querySelector('.pn-auth a[href="/login"]'),
      element.querySelector('.pn-auth a[href="/signup"]'),
      element.querySelector('.pn-book')
    ].filter(node => node && getComputedStyle(node).display !== 'none');
    const colors = textItems.map(node => {
      const style = getComputedStyle(node);
      const background = style.backgroundColor === 'rgba(0, 0, 0, 0)' ? headerBackground : style.backgroundColor;
      return { text: node.textContent.trim(), ratio: ratio(style.color, background), color: style.color, background };
    });
    const rect = element.getBoundingClientRect();
    return { background: headerBackground, width: element.clientWidth, scrollWidth: element.scrollWidth, rectRight: rect.right, colors };
  });
  expect(metrics.background, `solid navy header at ${width}px`).toBe('rgb(15, 47, 99)');
  expect(metrics.scrollWidth, `header does not overflow at ${width}px`).toBeLessThanOrEqual(metrics.width);
  expect(metrics.rectRight, `header stays within viewport at ${width}px`).toBeLessThanOrEqual(width);
  for (const item of metrics.colors) expect(item.ratio, `${item.text} contrast at ${width}px`).toBeGreaterThanOrEqual(4.5);
  return metrics;
}

test('login, signup, and signed-out account pages render visibly at every requested width', async ({ page }) => {
  await mkdir(shots, { recursive: true });
  const issues = [];
  const unexpectedConsoleErrors = [];
  page.on('pageerror', error => issues.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/status of 401 \(Unauthorized\)/.test(message.text())) unexpectedConsoleErrors.push(message.text());
  });
  page.on('requestfailed', request => {
    const error = request.failure()?.errorText || '';
    if (request.url().startsWith('http://127.0.0.1:3137/') && error !== 'net::ERR_ABORTED') issues.push(`${request.url()} ${error}`);
  });
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin !== 'http://127.0.0.1:3137' || response.status() < 400) return;
    const expectedSignedOutProbe = response.status() === 401 && /^\/api\/auth\/(me|profile)$/.test(url.pathname);
    if (!expectedSignedOutProbe) issues.push(`${response.status()} ${url.pathname}`);
  });

  const pages = [
    { path: '/login', visible: ['#login-form', '#login-email', '#login-password'] },
    { path: '/signup', visible: ['#signup-form', '#signup-name', '#signup-email', '#signup-password', '#signup-player-mode'] },
    { path: '/profile', visible: ['#profile-signed-out', '#profile-signed-out a[href^="/login"]'] },
    { path: '/host/register', visible: ['#host-register-signed-out', '#host-register-signed-out a[href^="/login"]'] }
  ];

  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    for (const entry of pages) {
      const response = await page.goto(entry.path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), entry.path).toBe(200);
      for (const selector of entry.visible) await expect(page.locator(selector), `${entry.path} ${selector} at ${width}px`).toBeVisible();
      const headerMetrics = await checkHeader(page, width);
      if (entry.path === '/login' || entry.path === '/signup') {
        const formTop = await page.locator(entry.path === '/login' ? '#login-form' : '#signup-form').evaluate(element => element.getBoundingClientRect().top + scrollY);
        expect(formTop, `${entry.path} form stays near the initial viewport at ${width}px`).toBeLessThan(1000);
      }
      await page.screenshot({ path: resolve(shots, `${entry.path.slice(1).replace('/', '-') || 'home'}-${width}.png`) });
      console.log(`render ${entry.path} at ${width}px: visible, header=${headerMetrics.background}, contrast>=4.5`);
    }
  }
  expect(issues, 'page errors and failed app assets').toEqual([]);
  expect(unexpectedConsoleErrors, 'unexpected browser console errors').toEqual([]);
});

test('shared header stays readable on every product page', async ({ page }) => {
  const paths = ['/', '/app', '/discover', '/tournaments/blr-pickleball-open', '/live', '/rankings', '/dashboard', '/host', '/profile', '/host/register'];
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of paths) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#pn-header')).toBeVisible();
      await expect(page.locator('.pn-brand-name')).toBeVisible();
      await expect(page.locator('.pn-menu-toggle')).toBeVisible();
      if (width >= 1024) await expect(page.locator('.pn-desktop-nav')).toBeVisible();
      if (path !== '/') await expect(page.locator('.pn-header')).toHaveCSS('background-color', 'rgb(15, 47, 99)');
      console.log(`shared header ${path} at ${width}px: visible and readable`);
    }
  }
});

test('signed-in profile and host upgrade forms are visible and captured at every width', async ({ page }) => {
  await mkdir(shots, { recursive: true });
  const email = `responsive-${Date.now()}@example.test`;
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/signup');
  await page.locator('#signup-name').fill('Responsive Player');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-password').fill('browser-test-password-8');
  await page.locator('#signup-confirm').fill('browser-test-password-8');
  await page.locator('#signup-terms').check();
  await page.locator('#signup-submit').click();
  await page.waitForURL('**/discover');

  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/profile');
    await expect(page.locator('#profile-form')).toBeVisible();
    for (const selector of ['#profile-name', '#profile-email', '#profile-phone', '#profile-form button[type="submit"]']) await expect(page.locator(selector)).toBeVisible();
    await checkHeader(page, width, true);
    await page.screenshot({ path: resolve(shots, `profile-signed-in-${width}.png`) });

    await page.goto('/host/register');
    await expect(page.locator('#host-register-form')).toBeVisible();
    for (const selector of ['#host-city', '#host-phone', '#host-terms', '#host-register-form button[type="submit"]']) await expect(page.locator(selector)).toBeVisible();
    await checkHeader(page, width, true);
    await page.screenshot({ path: resolve(shots, `host-register-signed-in-${width}.png`) });
  }
});

test('legacy page paths redirect to the matching clean account routes', async ({ page }) => {
  const paths = [
    ['/playnation_sign_in/code.html', '/login'],
    ['/playnation_create_account/code.html', '/signup'],
    ['/playnation_profile/code.html', '/profile'],
    ['/playnation_host_registration/code.html', '/host/register']
  ];
  for (const [legacy, clean] of paths) {
    await page.goto(legacy);
    await expect(page).toHaveURL(new RegExp(`${clean.replaceAll('/', '\\/')}$`));
    await expect(page.locator('#pn-header')).toBeVisible();
  }
});

test('script failure fallback and no-script notice are available', async ({ page, browser }) => {
  await page.goto('/login');
  await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'simulated page script failure' })));
  await expect(page.locator('#pn-page-script-error')).toBeVisible();
  await expect(page.locator('#pn-page-script-error')).toContainText('Reload page');
  await expect(page.locator('#pn-page-script-error a[href="/"]')).toHaveText('Go to PlayNation home');
  await expect(page.locator('noscript')).toHaveCount(1);

  const noScriptContext = await browser.newContext({ javaScriptEnabled: false });
  const noScriptPage = await noScriptContext.newPage();
  await noScriptPage.goto('http://127.0.0.1:3137/login');
  await expect(noScriptPage.locator('#pn-noscript-warning')).toBeVisible();
  await noScriptContext.close();
});
