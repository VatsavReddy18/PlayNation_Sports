import { test, expect } from '@playwright/test';

const diagnostics = new WeakMap();
const viewportWidths = [1920, 1440, 1280, 1100, 1024, 768, 390];

test.beforeEach(async ({ page }) => {
  const result = { consoleErrors: [], pageErrors: [], failedRequests: [], httpErrors: [], expectedUnavailableResponses: [] };
  diagnostics.set(page, result);
  page.on('console', message => { if (message.type() === 'error') result.consoleErrors.push(message.text()); });
  page.on('pageerror', error => result.pageErrors.push(error.stack || error.message));
  page.on('requestfailed', request => result.failedRequests.push(`${request.url()} (${request.failure()?.errorText || 'request failed'})`));
  page.on('response', response => {
    if (!response.ok()) result.httpErrors.push(`${response.status()} ${response.url()}`);
  });
});

test.afterEach(async ({ page }, testInfo) => {
  const result = diagnostics.get(page);
  if (!result) return;
  console.log(`Browser diagnostics for ${testInfo.title}: ${JSON.stringify(result)}`);
  const expectedConsoleResponses = result.consoleErrors.filter(message => /status of (400|401) \(/.test(message) || (result.expectedUnavailableResponses.length && /status of 503 \(/.test(message)));
  const unexpectedConsoleErrors = result.consoleErrors.filter(message =>
    !/status of (400|401) \(/.test(message) && !(result.expectedUnavailableResponses.length && /status of 503 \(/.test(message))
  );
  const unexpectedHttpErrors = result.httpErrors.filter(entry => {
    const status = Number(entry.split(' ', 1)[0]);
    return status >= 400 && ![400,401].includes(status) && !result.expectedUnavailableResponses.includes(entry);
  });
  const unexpectedNetworkFailures = result.failedRequests.filter(entry => entry.includes('127.0.0.1:3137') && !entry.includes('net::ERR_ABORTED'));
  console.log(`Expected auth/validation HTTP responses logged by Chromium: ${JSON.stringify(expectedConsoleResponses)}`);
  expect(result.pageErrors).toEqual([]);
  expect(unexpectedConsoleErrors).toEqual([]);
  expect(unexpectedNetworkFailures).toEqual([]);
  expect(unexpectedHttpErrors).toEqual([]);
});

test('player signup, profile save, logout, and login with next use the actual forms', async ({ page }) => {
  const email = `player-${Date.now()}@example.test`;
  await page.goto('/signup');
  await expect(page.getByRole('button', { name: "I'm a Player" })).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#pn-footer-mount').getByRole('link', { name: 'Register as a Host' })).toHaveAttribute('href','/signup?role=host');
  await page.locator('#signup-name').fill('Browser Player');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-phone').fill('+1 (212) 555-2233');
  await page.locator('#signup-password').fill('browser-test-password-8');
  await page.locator('#signup-confirm').fill('browser-test-password-8');
  await page.locator('#signup-terms').check();
  await page.locator('#signup-submit').click();
  await page.waitForURL('**/discover');
  await expect(page.locator('.pn-profile-toggle')).toContainText('Browser');

  await page.goto('/profile');
  await expect(page.locator('#profile-form')).toBeVisible();
  await page.locator('#profile-name').fill('Browser Player Updated');
  await page.locator('#profile-form button[type="submit"]').click();
  await expect(page.locator('#profile-message')).toHaveText('Profile saved.');

  await page.locator('.pn-menu-toggle').click();
  await expect(page.locator('#pn-mobile-menu')).toBeVisible();
  await page.locator('#pn-mobile-menu [data-pn-logout]').click();
  await page.waitForURL('**/login');

  await page.goto('/login?next=%2Fprofile');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill('browser-test-password-8');
  await page.locator('#login-submit').click();
  await page.waitForURL('**/profile');
  await expect(page.locator('#profile-role')).toHaveText('Player');
});

test('host signup preselects Host, host upgrade and mode switching work', async ({ page }) => {
  const email = `host-${Date.now()}@example.test`;
  await page.goto('/signup?role=host');
  await expect(page.getByRole('button', { name: 'I\'m a Host or Organizer' })).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#host-signup-fields')).toBeVisible();
  await page.locator('#signup-name').fill('AlexandriaVeryLongOrganizerFirstName Host');
  await page.locator('#signup-phone').fill('+91 98765 43210');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-password').fill('browser-test-password-8');
  await page.locator('#signup-confirm').fill('browser-test-password-8');
  await page.locator('#signup-organisation').fill('Browser Sports Group');
  await page.locator('#signup-country').selectOption('IN');
  await page.locator('#signup-state').selectOption('KA');
  await page.locator('#signup-city').selectOption('Bengaluru');
  await page.locator('input[name="host-sport"][value="Pickleball"]').check();
  await page.locator('#host-terms').check();
  await page.locator('#signup-submit').click();
  await page.waitForURL('**/host');
  await expect(page.locator('#host-console-main')).toHaveAttribute('data-access','granted');
  await expect(page.locator('.pn-profile-toggle')).toContainText('AlexandriaVeryLongOrganizerFirstName');

  for (const width of viewportWidths) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('.pn-menu-toggle')).toBeVisible();
    const nav = page.locator('.pn-desktop-nav');
    if (width >= 1024) {
      await expect(nav).toBeVisible();
      for (const label of ['Discover','Tournaments','Live Scoring','Rankings','Dashboard']) await expect(nav.getByRole('link', { name: label })).toBeVisible();
    } else {
      await expect(nav).toBeHidden();
    }
    const headerWidth = await page.locator('#pn-header').evaluate(element => ({ scroll: element.scrollWidth, client: element.clientWidth }));
    expect(headerWidth.scroll).toBeLessThanOrEqual(headerWidth.client);
    if (width < 1024) await expect(page.locator('.pn-profile-first-name')).toBeHidden();
    else await expect(page.locator('.pn-profile-first-name')).toBeVisible();
    console.log(`header viewport ${width}px: nav=${width >= 1024 ? 'visible' : 'collapsed'}, hamburger=visible, overflow=${headerWidth.scroll > headerWidth.client}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.pn-menu-toggle').click();
  await expect(page.locator('#pn-mobile-menu')).toBeVisible();
  const menuItems = page.locator('#pn-mobile-menu a[href], #pn-mobile-menu button:not([disabled])');
  const first = menuItems.first();
  const last = menuItems.last();
  await last.focus();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pn-mobile-menu')).toBeHidden();
  await expect(page.locator('.pn-menu-toggle')).toBeFocused();

  await page.locator('.pn-profile-toggle').click();
  await expect(page.locator('#pn-profile-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pn-profile-menu')).toBeHidden();
  await page.locator('.pn-profile-toggle').click();
  await page.locator('#pn-profile-menu [data-pn-mode="player"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-user-mode','player');
  await expect(page.locator('.pn-desktop-nav a[href="/host"]')).toHaveCount(0);

  await page.locator('.pn-menu-toggle').click();
  await page.locator('#pn-menu-layer').click({ position: { x: 1, y: 8 } });
  await expect(page.locator('#pn-mobile-menu')).toBeHidden();
  await page.locator('.pn-profile-toggle').click();
  await page.locator('#pn-profile-menu [data-pn-mode="host"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-user-mode','host');

  await page.locator('.pn-menu-toggle').click();
  await page.locator('#pn-mobile-menu [data-pn-logout]').click();
  await page.waitForURL('**/login');
  await page.goto('/login?role=host');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill('browser-test-password-8');
  await page.locator('#login-submit').click();
  await page.waitForURL('**/host');
  await expect(page.locator('#host-console-main')).toHaveAttribute('data-access','granted');
});

test('player upgrades the same account through the host registration page', async ({ page }) => {
  const email = `upgrade-${Date.now()}@example.test`;
  await page.goto('/signup');
  await page.locator('#signup-name').fill('Upgrade Player');
  await page.locator('#signup-email').fill(email);
  await page.locator('#signup-password').fill('browser-test-password-8');
  await page.locator('#signup-confirm').fill('browser-test-password-8');
  await page.locator('#signup-terms').check();
  await page.locator('#signup-submit').click();
  await page.waitForURL('**/discover');
  await page.goto('/host');
  await expect(page.getByText(/become a host to create tournaments/i)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Become a host' })).toHaveAttribute('href','/host/register');
  await page.goto('/host/register');
  await expect(page.locator('#host-register-form')).toBeVisible();
  await page.locator('#host-organisation').fill('Upgrade Sports');
  await page.locator('#host-country').selectOption('IN');
  await page.locator('#host-state').selectOption('MH');
  await page.locator('#host-city').selectOption('Pune');
  await page.locator('input[name="host-sport"][value="Pickleball"]').check();
  await page.locator('#host-phone').fill('+91 98765 43210');
  await page.locator('#host-terms').check();
  await page.locator('#host-register-form button[type="submit"]').click();
  await page.waitForURL('**/host');
  await expect(page.locator('.pn-profile-toggle')).toContainText('Upgrade');
  await page.goto('/profile');
  await expect(page.locator('#profile-role')).toHaveText('Host');
  await expect(page.locator('#profile-host-fields')).toBeVisible();
});

test('admin login redirects by the returned role and signup never grants admin', async ({ page }) => {
  await page.goto('/signup');
  await page.locator('#signup-role').evaluate(element => { element.value = 'admin'; });
  await page.locator('#signup-name').fill('Role Tamper');
  await page.locator('#signup-email').fill(`tamper-${Date.now()}@example.test`);
  await page.locator('#signup-password').fill('browser-test-password-8');
  await page.locator('#signup-confirm').fill('browser-test-password-8');
  await page.locator('#signup-terms').check();
  await page.locator('#signup-submit').click();
  await expect(page.locator('#signup-alert')).toContainText('Choose Player or Host');

  await page.goto('/login');
  await page.locator('#login-email').fill('playwright-admin@example.com');
  await page.locator('#login-password').fill('phase08-admin-pass');
  await page.locator('#login-submit').click();
  await page.waitForURL('**/dashboard');
  await expect(page.locator('.pn-profile-toggle')).toBeVisible();
  await page.goto('/profile');
  await expect(page.locator('#profile-role')).toHaveText('Admin');
});

test('region switch updates discovery demos, city choices and fees', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/discover');
  await page.locator('[data-pn-region]').first().selectOption('IN');
  await expect(page.locator('#tournaments-grid article')).toHaveCount(3);
  await expect(page.locator('#tournaments-grid')).toContainText('Bengaluru Open Pickleball Championship');
  await page.locator('[data-pn-region]').first().selectOption('US');
  await expect(page.locator('#tournaments-grid')).toContainText('New York Winter Pickleball Open');
  await expect(page.locator('#tournaments-grid')).not.toContainText('Bengaluru Open');
  await expect(page.locator('#city-select option')).toHaveCount(4);
  await expect(page.locator('#city-select option').nth(1)).toHaveText('New York');
  await expect(page.locator('#tournaments-grid article').first().locator('span.font-mono').first()).toContainText('$');
  await expect(page.locator('[data-pn-region]').first()).toHaveValue('US');
  await page.goto('/tournaments/nyc-winter-open');
  await expect(page.locator('#det-title')).toHaveText('New York Winter Pickleball Open');
  await expect(page.locator('#det-fee')).toContainText('$');
});

test('phone, verification and recovery pages render their real forms', async ({ page }) => {
  await page.goto('/phone?mode=signup');
  await expect(page.getByRole('heading', { name: 'Create an account with your phone' })).toBeVisible();
  await expect(page.locator('#phone-name')).toBeVisible();
  await expect(page.locator('#phone-country')).toBeVisible();
  await expect(page.locator('#phone-terms')).toBeVisible();
  await expect(page.locator('#pn-shell .pn-brand')).toBeVisible();
  await page.goto('/phone');
  await page.locator('#phone-country').selectOption('IN');
  await page.locator('#phone-number').fill('9876543210');
  const phoneUnavailable = page.waitForResponse(response => response.url().endsWith('/api/auth/phone/send-otp'));
  await page.getByRole('button', { name: 'Send verification code' }).click();
  const phoneResponse = await phoneUnavailable;
  diagnostics.get(page).expectedUnavailableResponses.push(`${phoneResponse.status()} ${phoneResponse.url()}`);
  expect(phoneResponse.status()).toBe(503);
  await expect(page.locator('#phone-message')).toContainText('SMS verification is not configured');

  await page.goto('/forgot-password');
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  await expect(page.locator('#forgot-email')).toBeVisible();
  await page.locator('#forgot-email').fill('account@example.test');
  const mailUnavailable = page.waitForResponse(response => response.url().endsWith('/api/auth/forgot-password'));
  await page.getByRole('button', { name: 'Send reset link' }).click();
  const mailResponse = await mailUnavailable;
  diagnostics.get(page).expectedUnavailableResponses.push(`${mailResponse.status()} ${mailResponse.url()}`);
  expect(mailResponse.status()).toBe(503);
  await expect(page.locator('#forgot-message')).toContainText('email delivery is not configured');

  await page.goto('/reset-password?token=single-use-token');
  await expect(page.locator('#reset-token')).toHaveValue('single-use-token');
  await expect(page.locator('#new-password')).toBeVisible();
  await expect(page.locator('#confirm-password')).toBeVisible();

  await page.goto('/verify-email?token=verification-token');
  await expect(page.locator('#verify-token')).toHaveValue('verification-token');
  await expect(page.getByRole('button', { name: 'Verify email' })).toBeVisible();
});
