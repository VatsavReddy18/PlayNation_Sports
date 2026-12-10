const countrySelect = document.querySelector('#live-country');
const title = document.querySelector('#live-title');
const badge = document.querySelector('[data-live-match-count]');
const grid = document.querySelector('#courts-grid');
const results = document.querySelector('#results-list');
const error = document.querySelector('#live-score-error');
const scoreboard = document.querySelector('[data-live-scoreboard]');
const finishButton = document.querySelector('#live-finish-button');
const readOnly = document.querySelector('#live-read-only');
let country = new URLSearchParams(location.search).get('country');
let matches = [];
let activeId = null;
let busy = false;

try {
  const region = JSON.parse(localStorage.getItem('playnation-region') || 'null');
  if (!['IN', 'US'].includes(country)) country = ['IN', 'US'].includes(region?.country) ? region.country : 'IN';
} catch { if (!['IN', 'US'].includes(country)) country = 'IN'; }

const countryName = code => code === 'IN' ? 'India' : 'United States';
const activeMatch = () => matches.find(match => match.id === activeId) || matches[0] || null;

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value ?? '';
}

function showError(message = '', kind = 'error') {
  error.textContent = message;
  error.dataset.kind = kind;
  error.hidden = !message;
}

function setBusy(value) {
  busy = value;
  document.querySelectorAll('[data-side], [data-reset-side], #live-finish-button').forEach(button => {
    button.disabled = value || button.dataset.allowed !== 'true';
  });
}

function renderMatch(match) {
  if (!match) {
    scoreboard.hidden = true;
    grid.innerHTML = '';
    results.innerHTML = '';
    badge.textContent = 'NO LIVE MATCHES';
    return;
  }
  scoreboard.hidden = false;
  setText('sb-court-badge', `${match.court} · ${match.status}`);
  setText('sb-match-meta', `${match.event} · ${match.division || 'Pickleball'}`);
  setText('sb-set-label', match.gameLabel || 'Pickleball · game in progress');
  setText('sb-team-a', match.teamA);
  setText('sb-team-b', match.teamB);
  setText('sb-sets-a', match.setsA || 'Set information not recorded');
  setText('sb-sets-b', match.setsB || 'Set information not recorded');
  setText('sb-score-a', match.scoreA);
  setText('sb-score-b', match.scoreB);
  setText('live-read-only', match.canEdit ? 'Host score controls' : 'Public read-only score');
  finishButton.hidden = !match.canEdit || match.status === 'FINAL';
  readOnly.hidden = match.canEdit;
  document.querySelectorAll('[data-side], [data-reset-side]').forEach(button => {
    button.hidden = !match.canEdit || match.status === 'FINAL';
    button.dataset.allowed = String(match.canEdit && match.status !== 'FINAL');
    button.disabled = busy || button.dataset.allowed !== 'true';
  });
  finishButton.dataset.allowed = String(match.canEdit && match.status !== 'FINAL');
  finishButton.disabled = busy || finishButton.dataset.allowed !== 'true';
  grid.innerHTML = '';
  for (const item of matches.filter(candidate => candidate.status !== 'FINAL')) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `live-match-card${item.id === match.id ? ' is-active' : ''}`;
    card.setAttribute('aria-pressed', String(item.id === match.id));
    card.innerHTML = '<span class="live-match-card-top"></span><span class="live-match-card-meta"></span><span class="live-team-score"></span><span class="live-team-score"></span>';
    card.children[0].textContent = `${item.court} · ${item.status}`;
    card.children[1].textContent = `${item.city} · ${item.event}`;
    card.children[2].textContent = `${item.teamA}  ${item.scoreA}`;
    card.children[3].textContent = `${item.teamB}  ${item.scoreB}`;
    card.addEventListener('click', () => { activeId = item.id; renderMatch(activeMatch()); });
    grid.append(card);
  }
  const finished = matches.filter(item => item.status === 'FINAL');
  results.replaceChildren();
  if (!finished.length) {
    const note = document.createElement('p');
    note.className = 'live-empty-note';
    note.textContent = 'Completed demo scores will appear here.';
    results.append(note);
  } else for (const item of finished) {
    const card = document.createElement('article');
    card.className = 'live-result-card';
    card.textContent = `${item.court} · ${item.event} · ${item.teamA} ${item.scoreA} – ${item.scoreB} ${item.teamB}`;
    results.append(card);
  }
}

async function loadMatches({ quiet = false } = {}) {
  if (busy && quiet) return;
  try {
    const response = await fetch(`/api/v1/live/matches?country=${encodeURIComponent(country)}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Could not load live matches (${response.status}).`);
    matches = Array.isArray(data.matches) ? data.matches : [];
    if (!matches.some(match => match.id === activeId)) activeId = matches[0]?.id || null;
    title.textContent = `${countryName(country)} Live Match Centre`;
    countrySelect.value = country;
    const liveCount = matches.filter(match => match.status !== 'FINAL').length;
    badge.textContent = `${liveCount} ${country === 'IN' ? 'INDIA' : 'US'} MATCH${liveCount === 1 ? '' : 'ES'} IN PLAY`;
    renderMatch(activeMatch());
    if (!quiet) showError('');
  } catch (cause) {
    if (!quiet) showError(cause instanceof TypeError ? 'Could not reach PlayNation. Check your connection and retry.' : cause.message);
  }
}

async function changeScore(side, delta) {
  const match = activeMatch();
  if (!match?.canEdit || busy) return;
  setBusy(true); showError('');
  try {
    const response = await fetch(`/api/v1/live/matches/${encodeURIComponent(match.id)}/score`, {
      method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ side, delta })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Score update failed (${response.status}).`);
    matches = matches.map(item => item.id === data.match.id ? data.match : item);
    renderMatch(activeMatch());
  } catch (cause) {
    showError(cause instanceof TypeError ? 'Could not reach PlayNation. The score was not changed.' : cause.message);
    await loadMatches({ quiet: true });
  } finally { setBusy(false); renderMatch(activeMatch()); }
}

async function resetScore(side) {
  const match = activeMatch();
  if (!match?.canEdit || busy) return;
  const team = side === 'a' ? match.teamA : match.teamB;
  if (!window.confirm(`Reset ${team}'s score to 0?`)) return;
  setBusy(true); showError('');
  try {
    const response = await fetch(`/api/v1/live/matches/${encodeURIComponent(match.id)}/reset`, {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ side })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Score reset failed (${response.status}).`);
    matches = matches.map(item => item.id === data.match.id ? data.match : item);
    renderMatch(activeMatch());
  } catch (cause) {
    showError(cause instanceof TypeError ? 'Could not reach PlayNation. The score was not changed.' : cause.message);
    await loadMatches({ quiet: true });
  } finally { setBusy(false); renderMatch(activeMatch()); }
}

async function finishMatch() {
  const match = activeMatch();
  if (!match?.canEdit || busy || !window.confirm('Mark this match final?')) return;
  setBusy(true); showError('');
  try {
    const response = await fetch(`/api/v1/live/matches/${encodeURIComponent(match.id)}/finalize`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Could not save result (${response.status}).`);
    matches = matches.map(item => item.id === data.match.id ? data.match : item);
    showError('Match result saved.', 'success');
  } catch (cause) { showError(cause instanceof TypeError ? 'Could not reach PlayNation. The result was not saved.' : cause.message); }
  finally { await loadMatches({ quiet: true }); setBusy(false); renderMatch(activeMatch()); }
}

document.querySelectorAll('[data-side]').forEach(button => button.addEventListener('click', () => changeScore(button.dataset.side, Number(button.dataset.delta))));
document.querySelectorAll('[data-reset-side]').forEach(button => button.addEventListener('click', () => resetScore(button.dataset.resetSide)));
finishButton.addEventListener('click', finishMatch);
countrySelect.addEventListener('change', () => {
  country = countrySelect.value;
  activeId = null;
  try { localStorage.setItem('playnation-region', JSON.stringify({ country })); } catch {}
  loadMatches();
});
document.addEventListener('playnation:regionchange', event => {
  if (!['IN', 'US'].includes(event.detail?.country) || country === event.detail.country) return;
  country = event.detail.country; activeId = null; loadMatches();
});

loadMatches();
window.setInterval(() => loadMatches({ quiet: true }), 4000);
