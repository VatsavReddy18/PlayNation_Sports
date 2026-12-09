import { ASSET_BASE, eyebrow, stackedLines } from './primitives.js';
import { siteContent } from './siteContent.js';

export function renderFacilities() {
  return `<section class="facilities-section" id="facilities" aria-labelledby="facilities-title"><div class="facilities-grid"><div class="facilities-intro"><img class="facilities-icon" src="${ASSET_BASE}/3.webp" alt="Athlete reaching for a shot on court" loading="lazy" data-inview data-from-scale=".85" data-tension="240" data-friction="20"><h2 class="section-title" id="facilities-title" data-inview>${stackedLines(siteContent.placesSection.title)}</h2><p class="facilities-copy" data-text-reveal>${siteContent.placesSection.description}</p></div><div class="court-cards">${siteContent.places.map((place, index) => `<figure class="court-card court-card--${place.tone}" data-inview data-delay="${index * 140}" data-from-y="48" data-tension="180" data-friction="26" data-hover-spring data-hover-scale="1.03"><img src="${ASSET_BASE}/${place.image}" alt="${place.alt}" loading="lazy"><figcaption><strong>${place.name}</strong><span>${place.description}</span></figcaption></figure>`).join('')}</div></div></section>`;
}
