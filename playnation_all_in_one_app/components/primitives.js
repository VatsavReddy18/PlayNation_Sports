export const ASSET_BASE = 'https://api.getlayers.ai/storage/v1/object/public/public/assets/baseline-88535e4000';

export function mark(className = '') {
  return `<svg class="tennis-mark ${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M4.8 5.6A9 9 0 0 0 4.8 18.4"/><path d="M19.2 5.6a9 9 0 0 1 0 12.8"/></svg>`;
}

export function arrowIcon(className = '') {
  return `<svg class="arrow-icon ${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
}

export function xIcon() {
  return '<svg class="x-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
}

export function eyebrow(text, tone = 'dark') {
  return `<span class="eyebrow eyebrow--${tone}"><i aria-hidden="true"></i>${text}</span>`;
}

export function pillButton({ label, variant = 'solid', href = '#', id = '', type = 'button', extra = '' }) {
  const tag = href ? 'a' : 'button';
  const destination = href ? `href="${href}"` : `type="${type}"`;
  return `<${tag} ${destination} ${id ? `id="${id}"` : ''} class="pill-button pill-button--${variant} ${extra}" data-hover-spring data-hover-x="5" data-spring-tension="320" data-spring-friction="20"><span>${label}</span>${arrowIcon('pill-arrow')}</${tag}>`;
}

export function arrowButton({ label, direction = 'next', variant = 'outline', id = '' }) {
  return `<button type="button" class="arrow-button arrow-button--${variant}" data-hover-spring data-hover-scale="1.15" data-spring-tension="320" data-spring-friction="18" aria-label="${label}" ${id ? `id="${id}"` : ''}>${arrowIcon(direction === 'prev' ? 'arrow-icon--prev' : '')}</button>`;
}

export function carouselDots({ count, active = 0, tone = 'dark', prefix }) {
  return `<div class="carousel-dots carousel-dots--${tone}" role="group" aria-label="Choose slide">${Array.from({ length: count }, (_, index) => `<button type="button" class="carousel-dot ${index === active ? 'is-active' : ''}" data-${prefix}-slide="${index}" aria-label="Show slide ${index + 1}" ${index === active ? 'aria-current="true"' : ''}><span></span></button>`).join('')}</div>`;
}

export function clipWords(text, className = '') {
  return text.split(/\s+/).map((word, index) => `<span class="clip-word ${className}" style="--word-index:${index}"><span class="clip-word__inner">${word}</span></span>`).join(' ');
}

export function stackedLines(lines, className = '') {
  return lines.map((line, index) => `<span class="clip-line ${className}" style="--line-index:${index}"><span class="clip-line__inner">${line}</span></span>`).join('');
}

export function springTo(element, target = {}, config = {}) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const reducedState = element.__springState || { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
    Object.assign(reducedState, target);
    element.__springState = reducedState;
    for (const key of ['x', 'y', 'scale', 'rotate', 'opacity']) {
      if (reducedState[key] === undefined) continue;
      const suffix = key === 'rotate' ? 'deg' : (key === 'scale' || key === 'opacity' ? '' : 'px');
      element.style.setProperty(`--spring-${key}`, `${reducedState[key]}${suffix}`);
    }
    return;
  }
  const tension = config.tension || 260;
  const friction = config.friction || 26;
  if (element.__springFrame) cancelAnimationFrame(element.__springFrame);
  const state = element.__springState || { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
  const velocity = { x: 0, y: 0, scale: 0, rotate: 0, opacity: 0 };
  element.__springState = state;
  let previous = performance.now();
  const tick = now => {
    const dt = Math.min((now - previous) / 1000, 0.032);
    previous = now;
    let settled = true;
    for (const key of Object.keys(velocity)) {
      if (target[key] === undefined) continue;
      velocity[key] += (-tension * (state[key] - target[key]) - friction * velocity[key]) * dt;
      state[key] += velocity[key] * dt;
      if (Math.abs(state[key] - target[key]) > 0.001 || Math.abs(velocity[key]) > 0.01) settled = false;
      else { state[key] = target[key]; velocity[key] = 0; }
    }
    element.style.setProperty('--spring-x', `${state.x}px`);
    element.style.setProperty('--spring-y', `${state.y}px`);
    element.style.setProperty('--spring-scale', state.scale);
    element.style.setProperty('--spring-rotate', `${state.rotate}deg`);
    element.style.setProperty('--spring-opacity', state.opacity);
    if (!settled) element.__springFrame = requestAnimationFrame(tick);
    else element.__springFrame = 0;
  };
  element.__springFrame = requestAnimationFrame(tick);
}

export function setupInview(scope = document) {
  const nodes = scope.querySelectorAll('[data-inview]');
  const reveal = node => {
    const fromY = Number(node.dataset.fromY || 28);
    const fromScale = Number(node.dataset.fromScale || 1);
    node.__springState = {
      x: 0,
      y: fromY,
      scale: fromScale,
      rotate: 0,
      opacity: 0
    };
    node.style.setProperty('--spring-y', `${fromY}px`);
    node.style.setProperty('--spring-scale', fromScale);
    node.style.setProperty('--spring-opacity', 0);
    node.classList.add('is-visible');
    springTo(node, { y: 0, scale: 1, opacity: 1 }, {
      tension: Number(node.dataset.tension || 200),
      friction: Number(node.dataset.friction || 26)
    });
  };
  if (!('IntersectionObserver' in window)) {
    nodes.forEach(reveal);
    return;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const node = entry.target;
      setTimeout(() => reveal(node), Number(node.dataset.delay || 0));
      observer.unobserve(node);
    }
  }, { threshold: 0.12 });
  nodes.forEach(node => observer.observe(node));
}

export function setupHoverSprings(scope = document) {
  const finePointer = window.matchMedia('(min-width: 769px) and (hover: hover) and (pointer: fine)');
  const attach = () => {
    scope.querySelectorAll('[data-hover-spring]').forEach(element => {
      if (element.dataset.springReady) return;
      element.dataset.springReady = 'true';
      const apply = active => {
        if (!finePointer.matches) return springTo(element, { x: 0, y: 0, scale: 1, rotate: 0 }, { tension: 300, friction: 22 });
        springTo(element, active ? {
          x: Number(element.dataset.hoverX || 0),
          y: Number(element.dataset.hoverY || 0),
          scale: Number(element.dataset.hoverScale || 1),
          rotate: Number(element.dataset.hoverRotate || 0)
        } : { x: 0, y: 0, scale: 1, rotate: 0 }, {
          tension: Number(element.dataset.springTension || 300),
          friction: Number(element.dataset.springFriction || 22)
        });
      };
      element.addEventListener('pointerenter', () => apply(true));
      element.addEventListener('pointerleave', () => apply(false));
      element.addEventListener('focus', () => apply(true));
      element.addEventListener('blur', () => apply(false));
    });
  };
  attach();
  return attach;
}

