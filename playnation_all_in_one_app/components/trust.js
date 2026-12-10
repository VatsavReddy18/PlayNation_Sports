import { ASSET_BASE, arrowButton, carouselDots, eyebrow } from './primitives.js';
import { siteContent } from './siteContent.js';

const coaches = siteContent.trust.items.map((item, index) => ({ ...item, image: ['5.webp', '1.webp', '4.webp'][index], alt: 'Sports participant on court' }));

function ghostWords(words) {
  return `<div class="ghost-words" aria-hidden="true">${words.map((word, i) => `<span class="ghost-word ghost-word--${i + 1}" data-ghost-word>${word}</span>`).join('')}</div>`;
}

export function renderTrust() {
  return `<section class="trust-section" id="trust" aria-labelledby="trust-title">
    <div class="trust-badges"><div class="percent-badge" data-inview data-from-scale=".9" data-tension="220" data-friction="22"><strong>${siteContent.trust.badge}</strong><span>${siteContent.trust.badgeLabel}</span></div><article class="trust-note" data-inview data-delay="120" data-from-y="24" data-tension="200" data-friction="26"><span class="trust-note__index">#01</span><div><h2>${siteContent.trust.note}</h2><p>${siteContent.trust.description}</p></div></article></div>
    <h2 class="ghost-heading" id="trust-title">${ghostWords(coaches[0].words)}</h2>
    <a class="coach-card-link" data-coach-link href="${coaches[0].href}"${coaches[0].hostGate ? ' data-pn-host-gate' : ''}><figure class="coach-card" data-inview data-from-y="60" data-from-scale=".92" data-tension="170" data-friction="26"><img data-coach-image src="${ASSET_BASE}/${coaches[0].image}" alt="${coaches[0].alt}" loading="lazy"><figcaption><strong data-coach-name>${coaches[0].name}</strong><span data-coach-role>${coaches[0].role}</span></figcaption></figure></a>
    <div class="trust-controls"><div data-trust-prev>${arrowButton({ label: 'Previous coach', direction: 'prev', variant: 'outline' })}</div>${carouselDots({ count: 3, tone: 'dark', prefix: 'coach' })}<div data-trust-next>${arrowButton({ label: 'Next coach', variant: 'solid' })}</div></div>
  </section>`;
}

export function initTrust() {
  const title = document.querySelector('.ghost-heading');
  const image = document.querySelector('[data-coach-image]');
  const name = document.querySelector('[data-coach-name]');
  const role = document.querySelector('[data-coach-role]');
  const link = document.querySelector('[data-coach-link]');
  const dots = [...document.querySelectorAll('[data-coach-slide]')];
  if (!title || !image || !dots.length) return;
  let active = 0;
  const revealWhenSeen = () => {
    const section = document.querySelector('.trust-section');
    if (!section) return;
    if (!('IntersectionObserver' in window)) { title.classList.add('is-revealed'); return; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      title.classList.add('is-revealed');
      observer.disconnect();
    }, { threshold: 0.08 });
    observer.observe(section);
  };
  const show = index => {
    active = (index + coaches.length) % coaches.length;
    const coach = coaches[active];
    image.classList.add('is-crossfading');
    title.classList.remove('is-revealed');
    setTimeout(() => {
      image.src = `${ASSET_BASE}/${coach.image}`;
      image.alt = coach.alt;
      name.textContent = coach.name;
      role.textContent = coach.role;
      link.href = coach.href;
      if (coach.hostGate) link.setAttribute('data-pn-host-gate',''); else link.removeAttribute('data-pn-host-gate');
      title.innerHTML = ghostWords(coach.words);
      requestAnimationFrame(() => title.classList.add('is-revealed'));
      image.classList.remove('is-crossfading');
    }, 180);
    dots.forEach((dot, i) => { dot.classList.toggle('is-active', i === active); if (i === active) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
  };
  document.querySelector('[data-trust-prev] button')?.addEventListener('click', () => show(active - 1));
  document.querySelector('[data-trust-next] button')?.addEventListener('click', () => show(active + 1));
  dots.forEach(dot => dot.addEventListener('click', () => show(Number(dot.dataset.coachSlide))));
  revealWhenSeen();
}

