import { ASSET_BASE, carouselDots, clipWords, stackedLines } from './primitives.js';
import { siteContent } from './siteContent.js';
import { detectCountry, regionConfig } from './region-config.js';

const collections = siteContent.hero.cards.map((slide, index) => ({ ...slide, image: ['2.webp', '3.webp', '5.webp'][index], alt: 'Sports participant playing on court' }));

function collectionCard(index) {
  const slide = collections[index];
  return `<article class="collection-card" aria-live="polite"><img src="${ASSET_BASE}/${slide.image}" alt="${slide.alt}" loading="lazy"><div><p>${slide.brand}</p><h2>${slide.title}</h2><a href="${slide.href}"${slide.hostGate ? ' data-pn-host-gate' : ''}>${slide.cta} ${String.fromCharCode(8594)}</a></div></article>`;
}

export function renderHero() {
  return `<section class="hero-card" id="top" aria-labelledby="hero-title">
    <div class="hero-photo" data-parallax="0,12"><img src="${ASSET_BASE}/hero/hero-court.webp" alt="Players meeting on court" fetchpriority="high"></div>
    <div class="hero-shade" aria-hidden="true"></div>
    <div class="hero-content">
      <div class="hero-title-wrap"><h1 id="hero-title">${clipWords(siteContent.hero.title, 'hero-word')}</h1></div>
      <div class="hero-bottom">
        <p class="hero-tagline">${stackedLines(siteContent.hero.tagline, 'hero-line')}</p>
        <div class="pn-home-city-filter"><label for="pn-home-city">Browse pickleball near</label><select id="pn-home-city" aria-label="Choose a city"></select><a id="pn-home-city-link" href="/discover">Browse events</a></div>
        <div class="hero-aside">
          <div class="collection-slider" data-inview data-delay="650" data-from-y="28" data-tension="200" data-friction="26"><div data-collection-card>${collectionCard(0)}</div>${carouselDots({ count: 3, tone: 'light', prefix: 'collection' })}</div>
          <article class="membership-card" data-inview data-delay="780" data-from-y="28" data-tension="200" data-friction="26"><div class="membership-card__copy"><strong>04</strong><div class="member-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span>Tools to keep you in play</span></div><img src="${ASSET_BASE}/1.webp" alt="Sports participant ready to play" loading="lazy"></article>
        </div>
      </div>
    </div>
  </section>`;
}

export function initHero() {
  const citySelect = document.getElementById('pn-home-city');
  if (citySelect) {
    const citiesForCountry = country => regionConfig.cities[country] || [];
    const savedCountry = () => {
      try { const saved = JSON.parse(localStorage.getItem('playnation-region') || '{}'); if (saved.country) return saved.country; } catch {}
      return detectCountry({ locale: navigator.language, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    };
    let country = savedCountry();
    const setCities = () => {
      const cities = citiesForCountry(country);
      citySelect.replaceChildren(...cities.map(city => new Option(city.name, city.name)));
      const saved = (() => { try { return JSON.parse(localStorage.getItem('playnation-region') || '{}'); } catch { return {}; } })();
      if (cities.some(city => city.name === saved.city)) citySelect.value = saved.city;
      document.getElementById('pn-home-city-link').href = `/discover?city=${encodeURIComponent(citySelect.value)}`;
    };
    setCities();
    citySelect.addEventListener('change', () => { document.getElementById('pn-home-city-link').href = `/discover?city=${encodeURIComponent(citySelect.value)}`; });
    document.addEventListener('playnation:regionchange', event => { country = event.detail.country; setCities(); });
  }
  const card = document.querySelector('[data-collection-card]');
  const dots = [...document.querySelectorAll('[data-collection-slide]')];
  if (!card || !dots.length) return;
  let active = 0;
  const show = index => {
    active = index;
    const slide = collections[index];
    const outgoing = card.firstElementChild;
    const incoming = `<article class="collection-card collection-card--in" aria-live="polite"><img src="${ASSET_BASE}/${slide.image}" alt="${slide.alt}" loading="lazy"><div><p>${slide.brand}</p><h2>${slide.title}</h2><a href="${slide.href}"${slide.hostGate ? ' data-pn-host-gate' : ''}>${slide.cta} ${String.fromCharCode(8594)}</a></div></article>`;
    if (outgoing) {
      outgoing.classList.remove('collection-card--in');
      outgoing.classList.add('collection-card--out');
      card.insertAdjacentHTML('beforeend', incoming);
      setTimeout(() => outgoing.remove(), 400);
    } else card.innerHTML = incoming;
    dots.forEach((dot, i) => { dot.classList.toggle('is-active', i === index); if (i === index) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
  };
  dots.forEach(dot => dot.addEventListener('click', () => show(Number(dot.dataset.collectionSlide))));
  let timer;
  document.addEventListener('baseline:ready', () => { timer = setInterval(() => show((active + 1) % dots.length), 3800); }, { once: true });
  window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
}
