import { renderHero, initHero } from './hero.js';
import { renderTrust, initTrust } from './trust.js';
import { renderPrograms } from './programs.js';
import { renderFacilities } from './facilities.js';
import { renderStats } from './stats.js';
import { renderTestimonials } from './testimonials.js';
import { mountOverlays } from './overlays.js';
import { mark, setupHoverSprings, setupInview } from './primitives.js';
import { siteContent } from './siteContent.js';

if (location.pathname === '/') startBaselineHome();

function startBaselineHome() {
  const mount = document.getElementById('baseline-root');
  if (!mount) return;
  mount.hidden = false;
  document.title = siteContent.pageTitle;
  window.scrollTo(0, 0);
  mount.innerHTML = `<main class="baseline-main"><div class="page-frame">${renderHero()}${renderTrust()}${renderPrograms()}${renderFacilities()}${renderStats()}${renderTestimonials()}</div></main>${loaderMarkup()}`;

  let lenis = null;
  const scrollStop = () => lenis?.stop();
  const scrollStart = () => lenis?.start();
  document.addEventListener('baseline:scroll-stop', scrollStop);
  document.addEventListener('baseline:scroll-start', scrollStart);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    if (link.id === 'menu-book' || link.id === 'footer-book') return;
    const selector = link.getAttribute('href');
    if (!selector || selector === '#') return;
    const target = document.querySelector(selector);
    if (!target) return;
    event.preventDefault();
    if (lenis) lenis.scrollTo(target, { offset: -12 });
    else target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    history.replaceState(null, '', selector);
  });

  mountOverlays();
  initHero();
  initTrust();
  setupInview(mount);
  setupHoverSprings(document);
  setupWordReveal(mount);
  setupParallax(mount);
  updateAuthLinks();
  setupAdaptiveScale();
  startLoader(mount, () => lenis);
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    import('lenis').then(module => {
      if (!document.body.contains(mount)) return;
      const Lenis = module.default;
      lenis = new Lenis({ smoothWheel: true });
      if (document.documentElement.classList.contains('scroll-locked')) lenis.stop();
      const raf = time => { lenis.raf(time); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }).catch(() => {
      // Native scrolling remains available when the optional CDN import is unavailable.
    });
  }
}

function loaderMarkup() {
  return `<div class="loader-curtain" data-loader aria-label="Loading PlayNation"><div class="loader-brand">${mark()}<span>${siteContent.brand}</span></div><div class="loader-track"><i></i></div></div>`;
}

function startLoader(mount, getLenis) {
  const loader = mount.querySelector('[data-loader]');
  if (sessionStorage.getItem('pn-loader-seen') === '1' || sessionStorage.getItem('pn-skip-loader') === '1') {
    loader?.remove();
    document.documentElement.classList.remove('scroll-locked');
    document.documentElement.classList.add('baseline-ready');
    document.dispatchEvent(new CustomEvent('baseline:ready'));
    return;
  }
  sessionStorage.setItem('pn-loader-seen','1');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const minVisible = reduce ? 200 : 1400;
  const exitMs = reduce ? 0 : 850;
  document.documentElement.classList.add('scroll-locked');
  getLenis()?.stop();
  let ready = false;
  let minTimer;
  let maxTimer;
  const reveal = () => {
    if (ready) return;
    ready = true;
    clearTimeout(minTimer); clearTimeout(maxTimer);
    document.documentElement.classList.remove('scroll-locked');
    document.documentElement.classList.add('baseline-ready');
    getLenis()?.start();
    document.dispatchEvent(new CustomEvent('baseline:ready'));
    if (reduce) loader.remove();
    else {
      requestAnimationFrame(() => loader.classList.add('is-exiting'));
      setTimeout(() => loader.remove(), exitMs);
    }
  };
  const countdown = () => { if (!minTimer && !ready) minTimer = setTimeout(reveal, minVisible); };
  if (document.readyState === 'complete') countdown();
  else window.addEventListener('load', countdown, { once: true });
  maxTimer = setTimeout(reveal, reduce ? 650 : 2600);
}

function setupAdaptiveScale() {
  const update = () => {
    const FONT_BASE = 16, BASE_W = 1920, COEF = 0.6666;
    const reduction = ((BASE_W - innerWidth) / BASE_W) * 100 * COEF;
    const size = FONT_BASE - (FONT_BASE * reduction) / 100;
    if (size > FONT_BASE) document.documentElement.style.fontSize = `${size}px`;
    else document.documentElement.style.removeProperty('font-size');
  };
  update();
  window.addEventListener('resize', update, { passive: true });
}

function setupWordReveal(scope) {
  const nodes = [...scope.querySelectorAll('[data-text-reveal]')];
  nodes.forEach(node => {
    const text = node.textContent.trim().split(/\s+/);
    node.innerHTML = text.map((word, index) => `<span class="body-word" style="--word-index:${index}">${word}</span>`).join(' ');
  });
  if (!('IntersectionObserver' in window)) {
    nodes.forEach(node => node.classList.add('is-text-visible'));
    return;
  }
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    setTimeout(() => entry.target.classList.add('is-text-visible'), 250);
    observer.unobserve(entry.target);
  }), { threshold: 0.2 });
  nodes.forEach(node => observer.observe(node));
}

function setupParallax(scope) {
  let pending = false;
  const update = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const viewport = innerHeight;
      scope.querySelectorAll('[data-parallax]').forEach(element => {
        const [from, to] = element.dataset.parallax.split(',').map(Number);
        const rect = element.parentElement.getBoundingClientRect();
        const progress = Math.max(0, Math.min(1, (viewport - rect.top) / (viewport + rect.height)));
        element.style.transform = `translate3d(0, ${(from + (to - from) * progress).toFixed(2)}%, 0)`;
      });
      const trust = scope.querySelector('.trust-section');
      if (trust) {
        const rect = trust.getBoundingClientRect();
        const progress = Math.max(0, Math.min(1, (viewport - rect.top) / (viewport + rect.height)));
        const offsets = [[-3, 3], [3, -3], [-2, 4], [4, -3]];
        trust.querySelectorAll('[data-ghost-word]').forEach((word, index) => {
          const [start, end] = offsets[index % offsets.length];
          word.style.setProperty('--parallax-x', `${start + (end - start) * progress}%`);
        });
      }
    });
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  update();
}

async function updateAuthLinks() {
  const slots = [...document.querySelectorAll('[data-auth-links]')];
  if (!slots.length) return;
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!response.ok) return;
    const data = await response.json();
    if (!data?.user) return;
    slots.forEach(slot => { slot.innerHTML = `<a class="pill-button pill-button--light auth-link" href="/dashboard"><span>Dashboard</span><svg class="arrow-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>`; });
  } catch {
    // Keep public auth links visible when the session check cannot complete.
  }
}

