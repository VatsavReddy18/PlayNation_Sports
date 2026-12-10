import { arrowIcon, eyebrow, stackedLines } from './primitives.js';
import { siteContent } from './siteContent.js';

export function renderPrograms() {
  return `<section class="programs-section" id="programs" aria-labelledby="programs-title"><div class="section-shell">${eyebrow(siteContent.featuresSection.eyebrow)}<h2 class="section-title" id="programs-title" data-inview>${stackedLines(siteContent.featuresSection.title)}</h2><ul class="program-list">${siteContent.features.map(([number, name, description, href, hostGate], index) => `<li data-inview data-delay="${index * 90}" data-from-y="26" data-tension="190" data-friction="26"><a class="program-row" href="${href}"${hostGate ? ' data-pn-host-gate' : ''}><span class="program-row__number">${number}</span><span class="program-row__copy"><strong>${name}</strong><span>${description}</span></span><span class="program-row__arrow" aria-hidden="true" data-hover-spring data-hover-x="8" data-hover-scale="1.04" data-spring-tension="300" data-spring-friction="20">${arrowIcon()}</span></a></li>`).join('')}</ul></div></section>`;
}
