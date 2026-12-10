import { getRankings } from './rankings-data.js';
import { regionConfig } from './region-config.js';

const controls = {
  country: document.querySelector('#rank-country'), city: document.querySelector('#rank-city'),
  format: document.querySelector('#rank-format'), level: document.querySelector('#rank-level'),
  period: document.querySelector('#rank-period'), query: document.querySelector('#rank-search')
};
const list = document.querySelector('#rank-list');
const empty = document.querySelector('#rank-empty');
const status = document.querySelector('#rank-status');
const params = new URLSearchParams(location.search);
if (['IN','US'].includes(params.get('country'))) controls.country.value = params.get('country');
if (params.has('city')) controls.city.value = params.get('city');
if (params.has('format')) controls.format.value = params.get('format');
if (params.has('level')) controls.level.value = params.get('level');
if (['year','90days','all'].includes(params.get('period'))) controls.period.value = params.get('period');
if (params.has('q')) controls.query.value = params.get('q');

function render() {
  const country = controls.country.value;
  const cities = regionConfig.cities[country];
  const currentCity = controls.city.value;
  controls.city.innerHTML = `<option value="">All cities</option>${cities.map(item => `<option value="${item.name}">${item.name}</option>`).join('')}`;
  controls.city.value = cities.some(item => item.name === currentCity) ? currentCity : '';
  status.textContent = 'Demo rankings · Results are sample previews and do not represent live standings.';
  const { items, total } = getRankings({ country, city: controls.city.value, format: controls.format.value, level: controls.level.value, period: controls.period.value, query: controls.query.value, pageSize: 30 });
  list.innerHTML = items.map((player, index) => `<article class="pn-ranking-card"><span class="pn-rank-number">${index + 1}</span><div class="pn-ranking-player"><h2>${player.name}</h2><p>${player.city}, ${player.state} · ${player.level}</p></div><div class="pn-ranking-stats"><strong>${player.points.toLocaleString()}</strong><span>points</span></div><div class="pn-ranking-stats"><strong>${player.wins}–${player.losses}</strong><span>W–L</span></div><div class="pn-ranking-stats"><strong>${player.tournamentsPlayed}</strong><span>events</span></div></article>`).join('');
  empty.hidden = total > 0;
  list.hidden = total === 0;
  if (total) status.textContent = `${total} demo ${total === 1 ? 'player' : 'players'} · ${country === 'IN' ? 'India' : 'United States'} · Preview`;
}
for (const control of Object.values(controls)) control.addEventListener(control === controls.query ? 'input' : 'change', render);
document.addEventListener('playnation:regionchange', event => { controls.country.value = event.detail.country; controls.city.value = ''; render(); });
render();
