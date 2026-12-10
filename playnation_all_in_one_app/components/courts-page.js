import { getCourts } from './courts-data.js';
import { regionConfig } from './region-config.js';

const countrySelect = document.querySelector('#court-country');
const citySelect = document.querySelector('#court-city');
const list = document.querySelector('#court-list');
const empty = document.querySelector('#court-empty');
const status = document.querySelector('#court-status');
const params = new URLSearchParams(location.search);
let savedCountry = '';
try { savedCountry = JSON.parse(localStorage.getItem('playnation-region') || 'null')?.country || ''; } catch {}
let country = ['IN','US'].includes(params.get('country')) ? params.get('country') : ['IN','US'].includes(savedCountry) ? savedCountry : 'IN';
let city = params.get('city') || '';

function render() {
  const cities = regionConfig.cities[country];
  countrySelect.value = country;
  citySelect.innerHTML = `<option value="">All cities</option>${cities.map(item => `<option value="${item.name}">${item.name}</option>`).join('')}`;
  if (!cities.some(item => item.name === city)) city = '';
  citySelect.value = city;
  status.textContent = 'Demo venues · Booking actions are coming soon.';
  const courts = getCourts(country, city);
  list.innerHTML = courts.map(venue => `<article class="pn-court-card"><img class="pn-court-photo" src="${venue.image}" data-fallback="/playnation_all_in_one_app/components/court-community.webp" alt="Illustrative demo image of a ${venue.surface.toLowerCase()} at ${venue.name}" loading="lazy" decoding="async" width="1200" height="675"><div class="pn-court-card-content"><p class="pn-eyebrow">${venue.sport} · ${venue.surface} · Demo image</p><h2>${venue.name}</h2><p>${venue.city} · ${country === 'IN' ? 'India' : 'United States'} · ${venue.courts} courts</p><div class="pn-court-card-bottom"><strong>${venue.price}</strong><button type="button" class="pn-button pn-button-outline" disabled aria-label="Booking preview coming soon for ${venue.name}">Booking Preview · Coming Soon</button></div></div></article>`).join('');
  list.querySelectorAll('.pn-court-photo').forEach(image => image.addEventListener('error', () => {
    if (image.src.endsWith(image.dataset.fallback)) { image.hidden = true; return; }
    image.src = image.dataset.fallback;
  }, { once: false }));
  empty.hidden = courts.length > 0;
  list.hidden = courts.length === 0;
}
countrySelect.addEventListener('change', () => { country = countrySelect.value; city = ''; const item = regionConfig.countries[country]; try { localStorage.setItem('playnation-region', JSON.stringify({ country, city: item.defaultCity })); } catch {} render(); });
citySelect.addEventListener('change', () => { city = citySelect.value; render(); });
document.addEventListener('playnation:regionchange', event => { country = event.detail.country; city = ''; render(); });
render();
