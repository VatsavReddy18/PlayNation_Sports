import { siteContent } from './siteContent.js';
import { cityFor, detectCountry, regionConfig } from './region-config.js';

const routes = [
  { label: 'Discover', href: '/discover', key: 'discover' },
  { label: 'Tournaments', href: '/tournaments/blr-pickleball-open', key: 'tournaments' },
  { label: 'Live Scoring', href: '/live', key: 'live' },
  { label: 'Rankings', href: '/rankings', key: 'rankings' },
  { label: 'Courts', href: '/courts', key: 'courts' },
  { label: 'Dashboard', href: '/dashboard', key: 'dashboard' }
];

const pages = [
  ['/','Home','Play pickleball, follow tournaments, track live scores, and find your next game with PlayNation.'],
  ['/login','Login','Sign in to your PlayNation account.'],
  ['/signup','Sign Up','Create a PlayNation account to discover tournaments and follow your sports community.'],
  ['/app','PlayNation App','Explore PlayNation’s multi-sport platform demo.'],
  ['/discover','Discover Tournaments','Find pickleball-first tournaments and events across sports.'],
  ['/live','Live Scoring','Follow live match scoring and results in the PlayNation demo.'],
  ['/rankings','Player Rankings','Explore player rankings in the PlayNation demo.'],
  ['/courts','Ground & Court Booking','Browse demo venues and courts in your selected region.'],
  ['/dashboard','Player Dashboard','View your PlayNation player dashboard demo.'],
  ['/host','Host Console','Explore tournament and court management tools in the PlayNation demo.'],
  ['/profile','My Profile','Manage your PlayNation account and organizer details.'],
  ['/host/register','Register as a Host','Upgrade your PlayNation player account to organize sports events.']
];

function currentKey(path) {
  if (/^\/tournaments\/[^/]+\/?$/.test(path)) return 'tournaments';
  return ({ '/':'home','/login':'login','/signup':'signup','/app':'app','/discover':'discover','/live':'live','/rankings':'rankings','/courts':'courts','/dashboard':'dashboard','/host':'host','/profile':'profile','/host/register':'host-register' })[path] || '';
}

function pageFor(path) {
  if (/^\/tournaments\/[^/]+\/?$/.test(path)) return ['Tournament Details | PlayNation','View tournament information in the PlayNation demo.'];
  const item = pages.find(([route]) => route === path.replace(/\/$/, '') || (route === '/' && path === '/'));
  return item ? [`${item[1]} | PlayNation`, item[2]] : ['Page Not Found | PlayNation','This PlayNation page could not be found.'];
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

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function currentCountry(user) {
  if (['/rankings','/courts'].includes(location.pathname)) {
    const requested = new URLSearchParams(location.search).get('country');
    if (['IN','US'].includes(requested)) return requested;
  }
  try {
    const saved = localStorage.getItem('playnation-region');
    if (saved) return JSON.parse(saved).country || user?.country || detectCountry({ locale: navigator.language, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  } catch {}
  return user?.country || detectCountry({ locale: navigator.language, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
}

function regionSwitcher(user, mobile = false) {
  const country = currentCountry(user);
  return `<label class="pn-region-switch${mobile ? ' pn-region-switch-mobile' : ''}"><span>${mobile ? 'Region / currency' : 'Region'}</span><select data-pn-region aria-label="Choose region and currency"><option value="IN"${country === 'IN' ? ' selected' : ''}>India · INR</option><option value="US"${country === 'US' ? ' selected' : ''}>USA · USD</option></select></label>`;
}

function profileInitials(user) {
  const parts = String(user.fullName || user.email || 'P').trim().split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] || 'P'}${parts.length > 1 ? parts.at(-1)[0] : ''}`.toUpperCase();
}

function activeMode(user) {
  if (!user || !['host','admin'].includes(user.role)) return 'player';
  try { return localStorage.getItem('playnation-mode') === 'player' ? 'player' : 'host'; }
  catch { return 'host'; }
}

function navLinks(key, user, mode, className = 'pn-nav-link') {
  const items = [...routes];
  if (user && mode === 'host' && ['host','admin'].includes(user.role)) items.push({ label: 'Host Console', href: '/host', key: 'host' });
  return items.map(({ label, href, key: itemKey }) =>
    `<a class="${className}${key === itemKey ? ' is-active' : ''}" href="${href}"${key === itemKey ? ' aria-current="page"' : ''}>${label}</a>`
  ).join('');
}

function profileMenu(user, mode) {
  const role = user.role === 'admin' ? 'Admin' : user.role === 'host' ? 'Host' : 'Player';
  const firstName = String(user.fullName || user.email || 'Player').trim().split(/\s+/)[0];
  const isHostAccount = user.role === 'host';
  const hostLink = ['host','admin'].includes(user.role) ? '<a class="pn-dropdown-link" href="/host">Host Console</a>' : '';
  const modeLink = isHostAccount
    ? `<button class="pn-dropdown-link" type="button" data-pn-mode="${mode === 'host' ? 'player' : 'host'}">Switch to ${mode === 'host' ? 'Player' : 'Host'} mode</button>`
    : '';
  return `<div class="pn-profile-menu" id="pn-profile-menu" role="menu" hidden>
    <div class="pn-profile-summary"><span class="pn-avatar" aria-hidden="true">${profileInitials(user)}</span><span class="pn-profile-summary-copy"><strong>${escapeHtml(user.fullName || 'Player')}</strong><span>${escapeHtml(user.email || '')}</span><span class="pn-role-badge">${role}</span></span></div>
    <a class="pn-dropdown-link" role="menuitem" href="/profile">My Profile</a>
    <a class="pn-dropdown-link" role="menuitem" href="/dashboard">Dashboard</a>${hostLink}${modeLink}
    <button class="pn-dropdown-link pn-dropdown-logout" role="menuitem" type="button" data-pn-logout>Logout</button>
  </div>`;
}

function renderMenu(key, user, mode) {
  const identity = user ? `<div class="pn-menu-profile"><span class="pn-avatar" aria-hidden="true">${profileInitials(user)}</span><span><strong>${escapeHtml(user.fullName || 'Player')}</strong><small>${user.role === 'host' ? 'Host' : user.role === 'admin' ? 'Admin' : 'Player'}</small></span><a class="pn-menu-profile-link" href="/profile">My Profile</a></div>` : '';
  const authLinks = user
    ? `<a class="pn-nav-link" href="/profile">My Profile</a><a class="pn-nav-link" href="/dashboard">Dashboard</a>${['host','admin'].includes(user.role) ? '<a class="pn-nav-link" href="/host">Host Console</a>' : '<a class="pn-nav-link" href="/host/register">Become a host</a>'}${user.role === 'host' ? `<button class="pn-nav-link pn-mode-link" type="button" data-pn-mode="${mode === 'host' ? 'player' : 'host'}">Switch to ${mode === 'host' ? 'Player' : 'Host'} mode</button>` : ''}<button class="pn-nav-link pn-mobile-logout" type="button" data-pn-logout>Logout</button>`
    : '<a class="pn-nav-link" href="/login">Login</a><a class="pn-nav-link" href="/signup">Sign Up</a><a class="pn-nav-link" href="/signup?role=host">Register as a Host</a>';
  return `<div class="pn-menu-layer" id="pn-menu-layer" hidden>
    <nav class="pn-menu-panel" id="pn-mobile-menu" aria-label="PlayNation menu" role="dialog" aria-modal="true" tabindex="-1">
      ${identity}<div class="pn-menu-group"><p>Explore PlayNation</p>${navLinks(key,user,mode)}</div>
      <div class="pn-menu-group"><p>Your account</p>${authLinks}${regionSwitcher(user, true)}</div>
      <a class="pn-menu-book" href="/#contact" data-pn-book>Book a Visit</a>
    </nav>
  </div>`;
}

function renderHeader(key, user) {
  const mode = activeMode(user);
  const auth = user
    ? `<div class="pn-user"><button class="pn-profile-toggle" type="button" aria-expanded="false" aria-controls="pn-profile-menu" aria-label="Open profile menu"><span class="pn-avatar" aria-hidden="true">${profileInitials(user)}</span><span class="pn-profile-first-name">${escapeHtml(String(user.fullName || user.email || 'Player').trim().split(/\s+/)[0])}</span><span class="pn-profile-caret" aria-hidden="true">⌄</span></button>${profileMenu(user,mode)}</div>`
    : `<div class="pn-auth"><a class="pn-button pn-button-outline${key === 'login' ? ' is-active' : ''}" href="/login"${key === 'login' ? ' aria-current="page"' : ''}>Login</a><a class="pn-button pn-button-primary${key === 'signup' ? ' is-active' : ''}" href="/signup"${key === 'signup' ? ' aria-current="page"' : ''}>Sign Up</a></div>`;
  return `<header class="pn-header" id="pn-header">
    <a class="pn-brand" href="/" aria-label="PlayNation home"><span class="pn-brand-mark" aria-hidden="true">P</span><span class="pn-brand-name">PlayNation</span></a>
    <nav class="pn-desktop-nav" aria-label="Main navigation">${navLinks(key,user,mode)}</nav>
    <div class="pn-header-actions">${auth}${regionSwitcher(user)}<a class="pn-button pn-book" href="/#contact" data-pn-book>Book a Visit</a><button class="pn-menu-toggle" type="button" aria-expanded="false" aria-controls="pn-menu-layer" aria-label="Open menu"><span></span><span></span></button></div>
    ${user ? '<span class="pn-profile-menu-placeholder" hidden></span>' : ''}
    ${renderMenu(key,user,mode)}
  </header>`;
}

function renderFooter(user) {
  const hostConsole = user && ['host','admin'].includes(user.role) ? [['Host Console','/host']] : [];
  const columns = [
    ['Platform',[['Discover Tournaments','/discover'],['Live Scoring','/live'],['Rankings','/rankings'],['Ground & Court Booking','/courts'],['Player Dashboard','/dashboard']]],
    ['Community',[['For Players','/discover'],...hostConsole,['Register as a Host',user ? '/host/register' : '/signup?role=host'],['All-in-One App','/app']]],
    ['PlayNation',[['Home','/'],['My Profile','/profile'],['Login','/login'],['Contact','/#contact']]]
  ];
  return `<footer class="pn-footer" id="pn-footer"><div class="pn-footer-top"><a class="pn-brand pn-footer-brand" href="/"><span class="pn-brand-mark" aria-hidden="true">P</span><span>PlayNation</span></a><p>Pickleball first. Every sport welcome.</p></div><div class="pn-footer-columns">${columns.map(([name,links])=>`<nav aria-label="${name}"><h2>${name}</h2>${links.map(([label,href])=>`<a href="${href}">${label}</a>`).join('')}</nav>`).join('')}</div><div class="pn-footer-bottom"><span>© 2026 PlayNation. All rights reserved.</span><span>${escapeHtml(siteContent.footer.email)}</span></div></footer>`;
}

async function currentUser() {
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const data = await response.json();
    return data.user || null;
  } catch { return null; }
}

function closeProfileMenu(restoreFocus = false) {
  const menu = document.getElementById('pn-profile-menu');
  const toggle = document.querySelector('.pn-profile-toggle');
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  toggle?.setAttribute('aria-expanded','false');
  if (restoreFocus) toggle?.focus();
}

function closeMenu(restoreFocus = false) {
  const layer = document.getElementById('pn-menu-layer');
  const toggle = document.querySelector('.pn-menu-toggle');
  if (!layer || layer.hidden) return;
  layer.hidden = true;
  toggle?.setAttribute('aria-expanded','false');
  toggle?.setAttribute('aria-label','Open menu');
  if (restoreFocus) toggle?.focus();
}

async function refreshShell() {
  const user = await currentUser();
  const key = currentKey(location.pathname);
  const shell = document.getElementById('pn-shell');
  if (shell) shell.innerHTML = renderHeader(key,user);
  const footer = document.getElementById('pn-footer-mount');
  if (footer) footer.innerHTML = renderFooter(user);
  document.body.dataset.userRole = user?.role || 'signed-out';
  document.body.dataset.userMode = activeMode(user);
  return user;
}

function installBehavior() {
  const next = new URLSearchParams(location.search).get('next') || new URLSearchParams(location.search).get('redirect');
  if (next && ['login','signup'].includes(currentKey(location.pathname))) {
    document.querySelectorAll('a[href="/login"],a[href="/signup"]').forEach(link => {
      if (link.closest('#pn-shell')) return;
      link.href = `${link.getAttribute('href')}?next=${encodeURIComponent(next)}`;
    });
  }

  document.addEventListener('click', async event => {
    const target = event.target;
    const menuToggle = target.closest('.pn-menu-toggle');
    const profileToggle = target.closest('.pn-profile-toggle');
    const logout = target.closest('[data-pn-logout]');
    const modeSwitch = target.closest('[data-pn-mode]');
    const regionSwitch = target.closest('[data-pn-region]');
    const menuLayer = document.getElementById('pn-menu-layer');
    const menuPanel = document.getElementById('pn-mobile-menu');
    const profileMenuEl = document.getElementById('pn-profile-menu');
    const profileButton = document.querySelector('.pn-profile-toggle');

    const hostGateLink = target.closest('a[data-pn-host-gate]');
    if (hostGateLink && document.body.dataset.userRole === 'signed-out') {
      event.preventDefault();
      sessionStorage.setItem('pn-skip-loader','1');
      location.assign('/login?next=%2Fhost');
      return;
    }

    if (menuToggle) {
      closeProfileMenu();
      const open = menuToggle.getAttribute('aria-expanded') !== 'true';
      menuToggle.setAttribute('aria-expanded',String(open));
      menuToggle.setAttribute('aria-label',open ? 'Close menu' : 'Open menu');
      if (menuLayer) menuLayer.hidden = !open;
      if (open) menuPanel?.querySelector('a,button')?.focus();
      return;
    }
    if (profileToggle) {
      closeMenu();
      const open = profileToggle.getAttribute('aria-expanded') !== 'true';
      if (profileMenuEl) profileMenuEl.hidden = !open;
      profileToggle.setAttribute('aria-expanded',String(open));
      return;
    }
    if (modeSwitch) {
      const mode = modeSwitch.dataset.pnMode;
      try { localStorage.setItem('playnation-mode',mode); } catch {}
      await refreshShell();
      document.querySelector(`[data-pn-mode="${mode === 'host' ? 'player' : 'host'}"]`)?.focus();
      return;
    }
    if (regionSwitch) return;
    if (logout) {
      logout.disabled = true;
      try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch {}
      sessionStorage.setItem('pn-skip-loader','1');
      location.assign('/login');
      return;
    }
    if (menuLayer && !menuLayer.hidden && target === menuLayer) { closeMenu(true); return; }
    if (profileMenuEl && !profileMenuEl.hidden && !profileMenuEl.contains(target) && !profileButton?.contains(target)) closeProfileMenu();

    const link = target.closest('a[href]');
    if (link && new URL(link.href, location.href).origin === location.origin && link.pathname !== location.pathname) {
      sessionStorage.setItem('pn-skip-loader','1');
      closeMenu();
    }
    document.querySelectorAll('[data-pn-book]').forEach(bookLink => {
      if (target === bookLink || bookLink.contains(target)) {
        if (location.pathname === '/' && typeof window.playNationOpenContact === 'function') event.preventDefault();
        else if (location.pathname !== '/') sessionStorage.setItem('pn-open-contact','1');
      }
    });
  });

  document.addEventListener('change', async event => {
    const select = event.target.closest('[data-pn-region]');
    if (!select) return;
    const country = select.value;
    const config = regionConfig.countries[country];
    const city = cityFor(country, config.defaultCity);
    const value = { country, state: city?.state || '', city: city?.name || '' };
    try { localStorage.setItem('playnation-region', JSON.stringify(value)); } catch {}
    for (const control of document.querySelectorAll('[data-pn-region]')) control.value = country;
    document.dispatchEvent(new CustomEvent('playnation:regionchange', { detail: value }));
    const user = await currentUser();
    if (user) {
      const response = await fetch('/api/auth/profile', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(value) });
      if (!response.ok) {
        select.setCustomValidity('Could not save this region to your profile.');
        select.reportValidity();
        select.setCustomValidity('');
      } else await refreshShell();
    }
    if (location.pathname === '/rankings') {
      const next = new URL(location.href);
      next.searchParams.set('country', country);
      next.searchParams.delete('city');
      location.assign(`${next.pathname}${next.search}${next.hash}`);
    }
  });

  document.addEventListener('keydown', event => {
    const layer = document.getElementById('pn-menu-layer');
    const panel = document.getElementById('pn-mobile-menu');
    if (event.key === 'Escape') {
      if (panel && layer && !layer.hidden) { event.preventDefault(); closeMenu(true); return; }
      const profile = document.getElementById('pn-profile-menu');
      if (profile && !profile.hidden) { event.preventDefault(); closeProfileMenu(true); }
      return;
    }
    if (event.key !== 'Tab' || !panel || layer?.hidden) return;
    const focusable = [...panel.querySelectorAll('a[href],button:not([disabled])')].filter(item => item.offsetParent !== null);
    if (!focusable.length) { event.preventDefault(); panel.focus(); return; }
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-pn-book]');
    if (link && location.pathname === '/' && typeof window.playNationOpenContact === 'function') {
      event.preventDefault();
      window.playNationOpenContact(link);
    }
  });
}

async function mountShell() {
  setMetadata();
  hideLegacyChrome();
  const user = await currentUser();
  const key = currentKey(location.pathname);
  document.body.dataset.routeKey = key;
  const shell = document.createElement('div');
  shell.id = 'pn-shell';
  shell.innerHTML = renderHeader(key,user);
  document.body.prepend(shell);
  const footer = document.createElement('div');
  footer.id = 'pn-footer-mount';
  footer.innerHTML = renderFooter(user);
  document.body.append(footer);
  document.body.dataset.userRole = user?.role || 'signed-out';
  document.body.dataset.userMode = activeMode(user);
  if (['app','discover','tournaments','live','rankings','courts','dashboard','host'].includes(key)) {
    const main = document.querySelector('main');
    if (main) {
      const banner = document.createElement('p');
      banner.className = 'pn-demo-banner';
      banner.textContent = 'Demo data · Some actions are previews and will be available in a later release.';
      main.prepend(banner);
    }
  }
  window.playNationRefreshShell = refreshShell;
  window.playNationSetMode = async mode => {
    try { localStorage.setItem('playnation-mode',mode); } catch {}
    return refreshShell();
  };
  installBehavior();
}

mountShell();
