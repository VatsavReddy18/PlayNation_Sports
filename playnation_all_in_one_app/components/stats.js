import { eyebrow, stackedLines } from './primitives.js';
import { siteContent } from './siteContent.js';

export function renderStats() {
  return `<section class="stats-section" aria-labelledby="stats-title"><div class="section-shell">${eyebrow(siteContent.statsSection.eyebrow, 'light')}<h2 class="section-title section-title--light" id="stats-title" data-inview>${stackedLines(siteContent.statsSection.title)}</h2><dl class="stats-grid">${siteContent.stats.map(([value, label], index) => `<div class="stat-cell" data-inview data-delay="${index * 110}" data-from-y="30" data-tension="180" data-friction="24"><dt class="sr-only">${label}</dt><dd><strong>${value}</strong><span>${label}</span></dd></div>`).join('')}</dl></div></section>`;
}
