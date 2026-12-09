import { mark, pillButton, eyebrow, stackedLines } from './primitives.js';
import { siteContent } from './siteContent.js';

export function renderFooter() {
  const columns = siteContent.footer.columns;
  return `<footer class="site-footer" id="contact"><div class="footer-inner">
    <div class="footer-cta"><div>${eyebrow(siteContent.footer.ctaEyebrow, 'light')}<p class="footer-title" data-inview data-from-y="20" data-tension="200" data-friction="24">${stackedLines(siteContent.footer.ctaTitle, 'footer-line')}</p></div><div class="footer-book-wrap" data-inview data-delay="150" data-from-y="20" data-tension="200" data-friction="24">${pillButton({ label: siteContent.footer.ctaButton, variant: 'light', href: '#contact', extra: 'footer-book', id: 'footer-book' })}</div></div>
    <div class="footer-columns"><div class="footer-brand"><a class="brand brand--footer" href="#top">${mark()}<span>${siteContent.brand}</span></a><p>${siteContent.footer.brandDescription}</p><address><a href="mailto:${siteContent.footer.email}">${siteContent.footer.email}</a><span>${siteContent.footer.location}</span></address></div>${columns.map(([title, links]) => `<nav class="footer-nav" aria-label="${title}"><h2>${title}</h2><ul>${links.map(([label, href]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></nav>`).join('')}</div>
    <div class="footer-bottom"><p>${siteContent.footer.copyright}</p><nav aria-label="Social media"><a href="#instagram">Instagram</a><a href="#x">X</a><a href="#youtube">YouTube</a><a href="#linkedin">LinkedIn</a></nav><nav aria-label="Legal"><a href="#privacy">Privacy</a><a href="#terms">Terms</a></nav></div>
  </div></footer>`;
}
