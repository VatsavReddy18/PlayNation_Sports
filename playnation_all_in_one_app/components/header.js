import { mark, pillButton } from './primitives.js';
import { siteContent } from './siteContent.js';

export function renderHeader() {
  return `<header class="site-header">
    <nav class="site-header__nav" aria-label="Main navigation">
      ${siteContent.hero.navigation.map(([label, href]) => `<a href="${href}">${label}</a>`).join('')}
    </nav>
    <a class="brand brand--header" href="#top" aria-label="${siteContent.brand} home">${mark()}<span>${siteContent.brand}</span></a>
    <div class="site-header__actions">
      <button class="text-link" type="button" data-open-contact>Book a Visit</button>
      <div class="header-auth" data-auth-links>${pillButton({ label: 'Log in', href: '/login', variant: 'outline-light', extra: 'auth-link' })}${pillButton({ label: 'Sign up', href: '/signup', variant: 'light', extra: 'auth-link' })}</div>
      <button class="menu-trigger" type="button" data-menu-open aria-label="Open menu" aria-expanded="false" aria-controls="baseline-menu"><span></span><span></span></button>
    </div>
  </header>`;
}

