import { arrowIcon, eyebrow, mark, pillButton, springTo, xIcon } from './primitives.js';
import { siteContent } from './siteContent.js';

const menuLinks = [['Tournaments', '/host'], ['Live Scoring', '/live'], ['Rankings', '/rankings'], ['Court Booking', '/courts']];

export function mountOverlays() {
  const mount = document.createElement('div');
  mount.id = 'baseline-portals';
  mount.innerHTML = `<div class="menu-overlay" id="baseline-menu" aria-hidden="true"><button class="overlay-backdrop" data-menu-close aria-label="Close menu" tabindex="-1"></button><div class="menu-panel" role="dialog" aria-modal="true" aria-label="Site menu"><div class="menu-top"><a class="brand brand--menu" href="#top">${mark()}<span>${siteContent.brand}</span></a><button type="button" class="overlay-close overlay-close--light" data-hover-spring data-hover-rotate="90" data-spring-tension="300" data-spring-friction="18" data-menu-close aria-label="Close menu">${xIcon()}</button></div><nav class="menu-links" aria-label="Menu">${menuLinks.map(([label, href], i) => `<a href="${href}"${href === '/host' ? ' data-pn-host-gate' : ''} style="--menu-index:${i}">${label}</a>`).join('')}</nav><div class="menu-bottom"><div>${pillButton({ label: 'Book a Visit', variant: 'light', href: '#contact', extra: 'menu-book', id: 'menu-book' })}<div class="menu-auth" data-auth-links>${pillButton({ label: 'Log in', href: '/login', variant: 'outline-light', extra: 'auth-link' })}${pillButton({ label: 'Sign up', href: '/signup', variant: 'light', extra: 'auth-link' })}</div></div><nav aria-label="Social media"><a href="https://instagram.com" target="_blank" rel="noopener">Instagram</a><a href="https://x.com" target="_blank" rel="noopener">X</a><a href="https://youtube.com" target="_blank" rel="noopener">YouTube</a><a href="https://linkedin.com" target="_blank" rel="noopener">LinkedIn</a></nav></div></div></div>
  <div class="contact-overlay" id="baseline-contact" aria-hidden="true"><button class="overlay-backdrop" data-contact-close aria-label="Close booking form" tabindex="-1"></button><section class="contact-panel" id="contact" role="dialog" aria-modal="true" aria-labelledby="contact-title" tabindex="-1"><header class="contact-panel__header"><div>${eyebrow('Book a visit')}<h2 id="contact-title"><span>Bring your</span><span>next game</span></h2></div><button type="button" class="overlay-close" data-hover-spring data-hover-rotate="90" data-spring-tension="300" data-spring-friction="18" data-contact-close aria-label="Close booking form">${xIcon()}</button></header><form class="contact-form" data-contact-form novalidate><label>Full name<input name="name" type="text" autocomplete="name" placeholder="Alex Rivera" required></label><label>Email<input name="email" type="email" autocomplete="email" placeholder="play@playnation.com" required></label><label>What would you like to know?<textarea name="message" rows="3" placeholder="I'd love to try a tournament, sport, or court you are interested in…" required></textarea></label><p class="contact-feedback" data-contact-feedback role="status" aria-live="polite"></p><button class="pill-button pill-button--solid" type="submit" data-contact-submit><span>Request a visit</span>${arrowIcon('pill-arrow')}</button></form><div class="contact-success" data-contact-success hidden><span class="success-check"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"/></svg></span><h3>Request received</h3><p data-contact-success-copy></p><button type="button" class="pill-button pill-button--solid" data-contact-done><span>Done</span>${arrowIcon('pill-arrow')}</button></div></section></div>`;
  document.body.append(mount);
  const menu = mount.querySelector('#baseline-menu');
  const contact = mount.querySelector('#baseline-contact');
  const menuPanel = mount.querySelector('.menu-panel');
  const contactPanel = mount.querySelector('.contact-panel');
  menuPanel.__springState = { x: 0, y: -24, scale: 1, rotate: 0, opacity: 0 };
  menuPanel.style.setProperty('--spring-y', '-24px');
  menuPanel.style.setProperty('--spring-opacity', 0);
  contactPanel.__springState = { x: 0, y: 28, scale: .96, rotate: 0, opacity: 0 };
  contactPanel.style.setProperty('--spring-y', '28px');
  contactPanel.style.setProperty('--spring-scale', .96);
  contactPanel.style.setProperty('--spring-opacity', 0);
  let locked = false;
  let lastFocus = null;
  let menuCloseTimer;
  let contactCloseTimer;
  const lockScroll = value => {
    locked = value;
    document.documentElement.classList.toggle('scroll-locked', value);
    document.dispatchEvent(new CustomEvent(value ? 'baseline:scroll-stop' : 'baseline:scroll-start'));
  };
  const closeMenu = () => {
    if (menu.getAttribute('aria-hidden') === 'true') return;
    menu.classList.remove('is-open'); menu.classList.add('is-closing'); menu.setAttribute('aria-hidden', 'true');
    springTo(menuPanel, { y: -24, opacity: 0 }, { tension: 220, friction: 28 });
    clearTimeout(menuCloseTimer);
    menuCloseTimer = setTimeout(() => menu.classList.remove('is-closing'), 420);
    document.querySelectorAll('[data-menu-open]').forEach(button => button.setAttribute('aria-expanded', 'false'));
    if (!contact.classList.contains('is-open')) lockScroll(false);
    lastFocus?.focus();
  };
  const openMenu = trigger => {
    clearTimeout(menuCloseTimer); menu.classList.remove('is-closing');
    lastFocus = trigger; menu.classList.add('is-open'); menu.setAttribute('aria-hidden', 'false');
    springTo(menuPanel, { y: 0, opacity: 1 }, { tension: 220, friction: 28 });
    trigger.setAttribute('aria-expanded', 'true'); lockScroll(true);
    mount.querySelector('.menu-links a')?.focus({ preventScroll: true });
  };
  const closeContact = () => {
    if (contact.getAttribute('aria-hidden') === 'true') return;
    contact.classList.remove('is-open'); contact.classList.add('is-closing'); contact.setAttribute('aria-hidden', 'true');
    springTo(contactPanel, { y: 28, scale: .96, opacity: 0 }, { tension: 240, friction: 26 });
    clearTimeout(contactCloseTimer);
    contactCloseTimer = setTimeout(() => contact.classList.remove('is-closing'), 420);
    if (!menu.classList.contains('is-open')) lockScroll(false);
    setTimeout(() => { mount.querySelector('[data-contact-form]').reset(); mount.querySelector('[data-contact-form]').hidden = false; mount.querySelector('[data-contact-success]').hidden = true; mount.querySelector('[data-contact-feedback]').textContent = ''; }, 350);
    lastFocus?.focus();
  };
  const openContact = trigger => {
    clearTimeout(contactCloseTimer); contact.classList.remove('is-closing');
    lastFocus = menu.classList.contains('is-open') && trigger?.id === 'menu-book'
      ? document.querySelector('[data-menu-open]')
      : (trigger || document.activeElement);
    closeMenu(); contact.classList.add('is-open'); contact.setAttribute('aria-hidden', 'false'); lockScroll(true);
    springTo(contactPanel, { y: 0, scale: 1, opacity: 1 }, { tension: 240, friction: 26 });
    setTimeout(() => mount.querySelector('[name="name"]').focus(), 120);
  };
  document.querySelectorAll('[data-menu-open]').forEach(button => button.addEventListener('click', () => openMenu(button)));
  mount.querySelectorAll('[data-menu-close]').forEach(button => button.addEventListener('click', closeMenu));
  mount.querySelectorAll('.menu-links a').forEach(link => link.addEventListener('click', closeMenu));
  document.querySelectorAll('[data-open-contact], #footer-book').forEach(button => button.addEventListener('click', event => { event.preventDefault(); openContact(button); }));
  mount.querySelectorAll('[data-contact-close], [data-contact-done]').forEach(button => button.addEventListener('click', closeContact));
  mount.querySelector('#menu-book').addEventListener('click', event => { event.preventDefault(); openContact(event.currentTarget); });
  contact.querySelector('.overlay-backdrop').addEventListener('click', closeContact);
  menu.querySelector('.overlay-backdrop').addEventListener('click', closeMenu);
  const closeTop = () => { if (contact.classList.contains('is-open')) closeContact(); else if (menu.classList.contains('is-open')) closeMenu(); };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { closeTop(); return; }
    if (event.key !== 'Tab') return;
    const activeOverlay = contact.classList.contains('is-open') ? contact : (menu.classList.contains('is-open') ? menu : null);
    if (!activeOverlay) return;
    const focusable = [...activeOverlay.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled])')]
      .filter(node => node.tabIndex >= 0 && node.getClientRects().length);
    if (!focusable.length) return;
    if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1).focus(); }
    else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); }
  });

  const form = mount.querySelector('[data-contact-form]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const feedback = mount.querySelector('[data-contact-feedback]');
    const button = mount.querySelector('[data-contact-submit]');
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries());
    button.disabled = true; button.classList.add('is-loading'); button.querySelector('span').textContent = 'Sending…';
    feedback.textContent = ''; feedback.classList.remove('is-error');
    try {
      const configResponse = await fetch('/api/v1/config', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const config = await configResponse.json().catch(() => ({}));
      if (!configResponse.ok || !config.apiBaseUrl) throw new Error(config.error?.message || 'The API configuration could not be loaded.');
      const apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, '');
      const response = await fetch(`${apiBaseUrl}/contact`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(values) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || data.message || data.error || `The contact service returned ${response.status}.`);
      form.hidden = true; mount.querySelector('[data-contact-success-copy]').textContent = `Thanks, ${values.name.trim().split(/\s+/)[0] || 'there'} — our team will be in touch to lock in your visit.`;
      mount.querySelector('[data-contact-success]').hidden = false;
    } catch (error) {
      feedback.textContent = error instanceof TypeError ? 'A network or browser access error stopped the request. Check your connection and the server CORS settings.' : `${error.message}`;
      feedback.classList.add('is-error');
    } finally {
      button.disabled = false; button.classList.remove('is-loading'); button.querySelector('span').textContent = 'Request a visit';
    }
  });
  window.playNationOpenContact = openContact;
  if (sessionStorage.getItem('pn-open-contact') === '1') {
    sessionStorage.removeItem('pn-open-contact');
    requestAnimationFrame(() => openContact());
  }
  return { openContact, closeMenu };
}

