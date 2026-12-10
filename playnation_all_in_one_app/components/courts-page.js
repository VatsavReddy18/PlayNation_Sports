import { getCourts } from './courts-data.js';
import { regionConfig } from './region-config.js';

const countrySelect = document.querySelector('#court-country');
const citySelect = document.querySelector('#court-city');
const list = document.querySelector('#court-list');
const empty = document.querySelector('#court-empty');
const status = document.querySelector('#court-status');
const params = new URLSearchParams(location.search);
let country = ['IN','US'].includes(params.get('country')) ? params.get('country') : 'IN';
let city = params.get('city') || '';

function render() {
  const cities = regionConfig.cities[country];
  countrySelect.value = country;
  citySelect.innerHTML = `<option value="">All cities</option>${cities.map(item => `<option value="${item.name}">${item.name}</option>`).join('')}`;
  if (!cities.some(item => item.name === city)) city = '';
  citySelect.value = city;
  status.textContent = 'Demo venues · Booking actions are coming soon.';
  const courts = getCourts(country, city);
  list.innerHTML = courts.map(venue => `<article class="pn-court-card"><span class="pn-court-icon" aria-hidden="true">⌂</span><p class="pn-eyebrow">${venue.sport} · ${venue.surface}</p><h2>${venue.name}</h2><p>${venue.city} · ${country === 'IN' ? 'India' : 'United States'}</p><div class="pn-court-card-bottom"><strong>${venue.price}</strong><button type="button" class="pn-button pn-button-outline" disabled aria-label="Booking coming soon">Coming soon</button></div></article>`).join('');
  empty.hidden = courts.length > 0;
  list.hidden = courts.length === 0;
}
countrySelect.addEventListener('change', () => { country = countrySelect.value; city = ''; const item = regionConfig.countries[country]; try { localStorage.setItem('playnation-region', JSON.stringify({ country, city: item.defaultCity })); } catch {} render(); });
citySelect.addEventListener('change', () => { city = citySelect.value; render(); });
document.addEventListener('playnation:regionchange', event => { country = event.detail.country; city = ''; render(); });
render();
