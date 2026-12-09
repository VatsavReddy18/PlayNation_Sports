import { regionConfig, detectCountry, cityFor } from './region-config.js';

function fill(select, items, selected, placeholder) {
  select.replaceChildren(new Option(placeholder, ''));
  for (const item of items) select.add(new Option(item.name, item.code || item.name));
  if (items.some(item => (item.code || item.name) === selected)) select.value = selected;
}

export function initRegionFields(prefix, { country = '', state = '', city = '' } = {}) {
  const countrySelect = document.getElementById(`${prefix}-country`);
  const stateSelect = document.getElementById(`${prefix}-state`);
  const citySelect = document.getElementById(`${prefix}-city`);
  if (!countrySelect || !stateSelect || !citySelect) return;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('playnation-region') || '{}'); } catch {}
  const detected = detectCountry({ locale: navigator.language, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const initialCountry = country || saved.country || detected;
  const initialConfig = regionConfig.countries[initialCountry];
  const initialCity = city || saved.city || initialConfig?.defaultCity || '';
  const initialState = state || saved.state || cityFor(initialCountry, initialCity)?.state || '';
  countrySelect.replaceChildren(new Option('Select country', ''), new Option('India', 'IN'), new Option('United States', 'US'));
  countrySelect.value = initialCountry;
  const refresh = (selectedState = '', selectedCity = '') => {
    const code = countrySelect.value;
    fill(stateSelect, regionConfig.states[code] || [], selectedState, 'Select state');
    const cities = regionConfig.cities[code] || [];
    fill(citySelect, stateSelect.value ? cities.filter(item => item.state === stateSelect.value) : cities, selectedCity, 'Select city');
    citySelect.disabled = !code;
    const region = regionConfig.countries[code];
    const phone = document.querySelector(`#${prefix}-phone`);
    if (phone && region) { phone.placeholder = `${region.phoneCode} ${code === 'IN' ? '98765 43210' : '(212) 555-0100'}`; phone.setAttribute('aria-label', `Phone number for ${region.name}`); }
  };
  refresh(initialState, initialCity);
  countrySelect.addEventListener('change', () => {
    const config = regionConfig.countries[countrySelect.value];
    const defaultCity = cityFor(countrySelect.value, config?.defaultCity);
    refresh(defaultCity?.state || '', config?.defaultCity || '');
    document.dispatchEvent(new CustomEvent('playnation:regionchange', { detail: { country: countrySelect.value } }));
  });
  stateSelect.addEventListener('change', () => {
    const city = citySelect.value;
    const options = regionConfig.cities[countrySelect.value].filter(item => item.state === stateSelect.value);
    fill(citySelect, options, options.some(item => item.name === city) ? city : '', 'Select city');
  });
  return {
    getValue: () => ({ country: countrySelect.value, state: stateSelect.value, city: citySelect.value }),
    setValue: value => { countrySelect.value = value.country || ''; refresh(value.state || '', value.city || ''); }
  };
}

window.PlayNationRegionForms = { initRegionFields };
