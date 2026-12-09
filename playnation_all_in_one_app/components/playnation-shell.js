import { siteContent } from './siteContent.js';

const routes = [
  { label: 'Discover', href: '/discover', key: 'discover' },
  { label: 'Tournaments', href: '/tournaments/blr-pickleball-open', key: 'tournaments' },
  { label: 'Live Scoring', href: '/live', key: 'live' },
  { label: 'Rankings', href: '/rankings', key: 'rankings' }
];

const pages = [
  ['/','Home','Play pickleball, follow tournaments, track live scores, and find your next game with PlayNation.'],
  ['/login','Login','Sign in to your PlayNation account.'],
  ['/signup','Sign Up','Create a PlayNation account to discover tournaments and follow your sports community.'],
  ['/app','PlayNation App','Explore PlayNation’s multi-sport platform demo.'],
  ['/discover','Discover Tournaments','Find pickleball-first tournaments and events across sports.'],
  ['/live','Live Scoring','Follow live match scoring and results in the PlayNation demo.'],
  ['/rankings','Player Rankings','Explore player rankings in the PlayNation demo.'],
  ['/dashboard','Player Dashboard','View your PlayNation player dashboard demo.'],
  ['/host','Host Console','Explore tournament and court management tools in the PlayNation demo.']
];

function pageFor(path) {
  if (/^\/tournaments\/[^/]+\/?$/.test(path)) return ['Tournament Details | PlayNation','View tournament information in the PlayNation demo.','tournaments'];
  const item = pages.find(([route]) => route === path.replace(/\/$/, '') || (route === '/' && path === '/'));
  if (!item) return ['Page Not Found | PlayNation','This PlayNation page could not be found.',''];
  const key = ({ '/':'home','/login':'login','/signup':'signup','/app':'app','/discover':'discover','/live':'live','/rankings':'rankings','/dashboard':'dashboard','/host':'host' })[item[0]];
  return [`${item[1]} | PlayNation`, item[2], key];
}

function currentKey(path) {
  if (path.startsWith('/tournaments/')) return 'tournaments';
  return ({ '/':'home','/login':'login','/signup':'signup','/app':'app','/discover':'discover','/live':'live','/rankings':'rankings','/dashboard':'dashboard','/host':'host' })[path] || '';
}

function setMetadata() {
  const [title, description] = pageFor(location.pathname);
  document.title = title;
  let meta = document.querySelector('meta[name="description"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.append(meta); }
  meta.content = description;
}

function hideLegacyChrome() {
  const main = document.querySelector('main');
  if (!main) return;
  const following = Node.DOCUMENT_POSITION_FOLLOWING;
  for (const header of document.querySelectorAll('body header')) {
    if (header.closest('dialog,[role="dialog"]') || header.closest('main')) continue;
    if (header.compareDocumentPosition(main) & following) { header.classList.add('pn-legacy-chrome'); break; }
  }
  const footers = [...document.querySelectorAll('body footer')].filter(footer => !footer.closest('dialog,[role="dialog"],main'));
  footers.at(-1)?.classList.add('pn-legacy-chrome');
}

function navLinks(key, user) {
  const items = [...routes, { label: 'Dashboard', href: '/dashboard', key: 'dashboard' }];
  if (user && ['host','admin'].includes(user.role)) items.push({ label: 'Host Console', href: '/host', key: 'host' });
  return items.map(({label,href,key:itemKey}) => `<a class="pn-nav-link${key === itemKey ? ' is-active' : ''}" href="${href}"${key === itemKey ? ' aria-current="page"' : ''}>${label}</a>`).join('');
}

function renderHeader(key, user) {
  const auth = user
    ? `<div class="pn-user"><span class="pn-user-name">${escapeHtml(user.fullName || user.name || 'Player')}</span><a class="pn-button pn-button-outline" href="/dashboard">Dashboard</a><button class="pn-button pn-logout" type="button" data-pn-logout>Log Out</button></div>`
    : `<div class="pn-auth"><a class="pn-button pn-button-outline${key === 'login' ? ' is-active' : ''}" href="/login"${key === 'login' ? ' aria-current="page"' : ''}>Login</a><a class="pn-button pn-button-primary${key === 'signup' ? ' is-active' : ''}" href="/signup"${key === 'signup' ? ' aria-current="page"' : ''}>Sign Up</a></div>`;
  return `<header class="pn-header" id="pn-header"><a class="pn-brand" href="/" aria-label="PlayNation home"><span class="pn-brand-mark" aria-hidden="true">P</span><span>PlayNation</span></a><nav class="pn-desktop-nav" aria-label="Main navigation">${navLinks(key,user)}</nav><div class="pn-header-actions"><a class="pn-button pn-book" href="/#contact" data-pn-book>Book a Visit</a>${auth}<button class="pn-menu-toggle" type="button" aria-expanded="false" aria-controls="pn-mobile-menu" aria-label="Open menu"><span></span><span></span></button></div><nav class="pn-mobile-menu" id="pn-mobile-menu" aria-label="Mobile navigation" hidden>${navLinks(key,user)}${user ? '' : '<a class="pn-nav-link" href="/login">Login</a><a class="pn-nav-link" href="/signup">Sign Up</a>'}${user ? '<button class="pn-nav-link pn-mobile-logout" type="button" data-pn-logout>Log Out</button>' : ''}<a class="pn-nav-link" href="/#contact">Book a Visit</a></nav></header>`;
}

function renderFooter(user) {
  const columns = [
    ['Platform',[['Discover Tournaments','/discover'],['Live Scoring','/live'],['Rankings','/rankings'],['Player Dashboard','/dashboard']]],
    ['Community',[['For Players','/discover'],...(user && ['host','admin'].includes(user.role) ? [['Host Console','/host']] : []),['All-in-One App','/app'],['Sign Up','/signup']]],
    ['PlayNation',[['Home','/'],['Login','/login'],['Contact','/#contact'],['Privacy','/']]]
  ];
  return `<footer class="pn-footer" id="contact"><div class="pn-footer-top"><a class="pn-brand pn-footer-brand" href="/"><span class="pn-brand-mark" aria-hidden="true">P</span><span>PlayNation</span></a><p>Pickleball first. Every sport welcome.</p></div><div class="pn-footer-columns">${columns.map(([name,links])=>`<nav aria-label="${name}"><h2>${name}</h2>${links.map(([label,href])=>`<a href="${href}">${label}</a>`).join('')}</nav>`).join('')}</div><div class="pn-footer-bottom"><span>© 2026 PlayNation. All rights reserved.</span><span>${siteContent.footer.email}</span></div></footer>`;
}

function escapeHtml(value) { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }

async function currentUser() {
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const data = await response.json();
    return data.user || null;
  } catch { return null; }
}

function installBehavior() {
  const next = new URLSearchParams(location.search).get('next') || new URLSearchParams(location.search).get('redirect');
  if (next && ['login','signup'].includes(currentKey(location.pathname))) {
    document.querySelectorAll('a[href="/login"],a[href="/signup"]').forEach(link => {
      link.href = `${link.getAttribute('href')}?next=${encodeURIComponent(next)}`;
    });
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link && new URL(link.href, location.href).origin === location.origin && link.pathname !== location.pathname) sessionStorage.setItem('pn-skip-loader','1');
  }, true);
  const toggle = document.querySelector('.pn-menu-toggle');
  const menu = document.querySelector('#pn-mobile-menu');
  toggle?.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.hidden = !open;
  });
  menu?.addEventListener('click', event => {
    if (event.target.closest('a')) { menu.hidden = true; toggle.setAttribute('aria-expanded','false'); }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') { menu.hidden = true; toggle.setAttribute('aria-expanded','false'); toggle.focus(); }
  });
  document.querySelectorAll('[data-pn-logout]').forEach(button => button.addEventListener('click', async () => {
    button.disabled = true;
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch {}
    sessionStorage.setItem('pn-skip-loader','1');
    location.assign('/');
  }));
  document.querySelectorAll('[data-pn-book]').forEach(link => link.addEventListener('click', event => {
    if (location.pathname !== '/') return;
    if (typeof window.playNationOpenContact === 'function') { event.preventDefault(); window.playNationOpenContact(link); }
  }));
  const unsupported = /^(register via upi|register division|register|verify upi|confirm upi|publish( event| tournament| to india calendar)?|save draft|hold ground slot|save & enable host mode|issue refund|post to partner board|pair up|invite as partner|save result)/i;
  document.querySelectorAll('button').forEach(button => {
    const labelNode = button.cloneNode(true);
    labelNode.querySelectorAll('.material-symbols-outlined,.material-icons').forEach(icon => icon.remove());
    const label = labelNode.textContent.replace(/\s+/g,' ').trim();
    if (!unsupported.test(label) || button.disabled) return;
    button.disabled = true;
    button.classList.add('pn-action-coming-soon');
    button.setAttribute('aria-label',`${label} — Coming soon`);
    button.append(document.createTextNode(' · Coming soon'));
  });
  document.querySelectorAll('a[href="/api/payments/export.csv"]').forEach(link => {
    const notice = document.createElement('span');
    notice.className = `${link.className} pn-action-coming-soon`;
    notice.textContent = 'Export CSV · Coming soon';
    notice.setAttribute('aria-disabled','true');
    link.replaceWith(notice);
  });
}

async function mountShell() {
  setMetadata();
  hideLegacyChrome();
  const user = await currentUser();
  const key = currentKey(location.pathname);
  document.body.dataset.routeKey = key;
  if (!user || !['host','admin'].includes(user.role)) {
    document.querySelectorAll('[data-nav="host"]').forEach(link => { link.hidden = true; });
  }
  const shell = document.createElement('div');
  shell.id = 'pn-shell';
  shell.innerHTML = renderHeader(key,user);
  document.body.prepend(shell);
  const footer = document.createElement('div');
  footer.id = 'pn-footer-mount';
  footer.innerHTML = renderFooter(user);
  document.body.append(footer);
  if (['app','discover','tournaments','live','rankings','dashboard','host'].includes(key)) {
    const main = document.querySelector('main');
    if (main) {
      const banner = document.createElement('p');
      banner.className = 'pn-demo-banner';
      banner.textContent = 'Demo data · Some actions are previews and will be available in a later release.';
      main.prepend(banner);
    }
  }
  installBehavior();
}

mountShell();
