import { eyebrow, stackedLines } from './primitives.js';
import { siteContent } from './siteContent.js';

export function renderTestimonials() {
  return `<section class="testimonials-section" id="testimonials" aria-labelledby="testimonials-title"><div class="section-shell">${eyebrow(siteContent.testimonialsSection.eyebrow)}<h2 class="section-title" id="testimonials-title" data-inview>${stackedLines(siteContent.testimonialsSection.title)}</h2><ul class="testimonial-grid">${siteContent.testimonials.map(([quote, name, role], index) => `<li class="testimonial-card" data-inview data-delay="${index * 120}" data-from-y="40" data-tension="180" data-friction="26" data-hover-spring data-hover-y="-8"><span class="quote-mark" aria-hidden="true">“</span><blockquote>${quote}</blockquote><figure class="testimonial-author"><figcaption><strong>${name}</strong><span>${role}</span></figcaption></figure></li>`).join('')}</ul></div></section>`;
}
