export const regionConfig = {
  countries: {
    IN: {
      code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN', phoneCode: '+91',
      phonePattern: '^(?:\\+91[\\s-]?)?[6-9]\\d{9}$', postalCodeLabel: 'PIN code',
      postalPattern: '^\\d{6}$', distanceUnit: 'km', dateStyle: 'd MMM yyyy', defaultTimezone: 'Asia/Kolkata',
      maxEntryFeeMinor: 5_000_000,
      defaultCity: 'Bengaluru'
    },
    US: {
      code: 'US', name: 'United States', currency: 'USD', locale: 'en-US', phoneCode: '+1',
      phonePattern: '^(?:\\+1[\\s.-]?)?(?:\\([2-9]\\d{2}\\)|[2-9]\\d{2})[\\s.-]?[2-9]\\d{2}[\\s.-]?\\d{4}$',
      postalCodeLabel: 'ZIP code', postalPattern: '^\\d{5}(?:-\\d{4})?$', distanceUnit: 'miles',
      maxEntryFeeMinor: 100_000,
      dateStyle: 'MMM d, yyyy', defaultTimezone: 'America/New_York', defaultCity: 'New York'
    }
  },
  states: {
    IN: [
      ['AN','Andaman and Nicobar Islands'],['AP','Andhra Pradesh'],['AR','Arunachal Pradesh'],['AS','Assam'],['BR','Bihar'],
      ['CH','Chandigarh'],['CG','Chhattisgarh'],['DN','Dadra and Nagar Haveli and Daman and Diu'],['DL','Delhi'],
      ['GA','Goa'],['GJ','Gujarat'],['HR','Haryana'],['HP','Himachal Pradesh'],['JK','Jammu and Kashmir'],['JH','Jharkhand'],
      ['KA','Karnataka'],['KL','Kerala'],['LA','Ladakh'],['LD','Lakshadweep'],['MP','Madhya Pradesh'],['MH','Maharashtra'],
      ['MN','Manipur'],['ML','Meghalaya'],['MZ','Mizoram'],['NL','Nagaland'],['OD','Odisha'],['PY','Puducherry'],['PB','Punjab'],
      ['RJ','Rajasthan'],['SK','Sikkim'],['TN','Tamil Nadu'],['TS','Telangana'],['TR','Tripura'],['UP','Uttar Pradesh'],
      ['UK','Uttarakhand'],['WB','West Bengal']
    ].map(([code, name]) => ({ code, name })),
    US: [
      ['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],['CT','Connecticut'],
      ['DE','Delaware'],['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],['IN','Indiana'],
      ['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],
      ['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],
      ['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],
      ['OH','Ohio'],['OK','Oklahoma'],['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],
      ['SD','South Dakota'],['TN','Tennessee'],['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],
      ['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming']
    ].map(([code, name]) => ({ code, name }))
  },
  cities: {
    IN: [
      ['Hyderabad','TS',17.3850,78.4867],['Bengaluru','KA',12.9716,77.5946],['Mumbai','MH',19.0760,72.8777],
      ['Pune','MH',18.5204,73.8567],['Delhi NCR','DL',28.6139,77.2090],['Chennai','TN',13.0827,80.2707],
      ['Kolkata','WB',22.5726,88.3639],['Ahmedabad','GJ',23.0225,72.5714],['Jaipur','RJ',26.9124,75.7873],
      ['Kochi','KL',9.9312,76.2673],['Chandigarh','CH',30.7333,76.7794],['Lucknow','UP',26.8467,80.9462],
      ['Visakhapatnam','AP',17.6868,83.2185],['Coimbatore','TN',11.0168,76.9558],['Indore','MP',22.7196,75.8577],
      ['Goa','GA',15.4909,73.8278]
    ].map(([name,state,latitude,longitude]) => ({ name, state, latitude, longitude, timezone: 'Asia/Kolkata' })),
    US: [
      ['New York','NY',40.7128,-74.0060,'America/New_York'],['Los Angeles','CA',34.0522,-118.2437,'America/Los_Angeles'],
      ['San Diego','CA',32.7157,-117.1611,'America/Los_Angeles'],['San Jose','CA',37.3382,-121.8863,'America/Los_Angeles'],
      ['Chicago','IL',41.8781,-87.6298,'America/Chicago'],['Houston','TX',29.7604,-95.3698,'America/Chicago'],
      ['Dallas','TX',32.7767,-96.7970,'America/Chicago'],['Austin','TX',30.2672,-97.7431,'America/Chicago'],
      ['San Antonio','TX',29.4241,-98.4936,'America/Chicago'],['Phoenix','AZ',33.4484,-112.0740,'America/Phoenix'],
      ['Scottsdale','AZ',33.4942,-111.9261,'America/Phoenix'],['Denver','CO',39.7392,-104.9903,'America/Denver'],
      ['Seattle','WA',47.6062,-122.3321,'America/Los_Angeles'],['Boston','MA',42.3601,-71.0589,'America/New_York'],
      ['Atlanta','GA',33.7490,-84.3880,'America/New_York'],['Miami','FL',25.7617,-80.1918,'America/New_York'],
      ['Naples','FL',26.1420,-81.7948,'America/New_York'],['Tampa','FL',27.9506,-82.4572,'America/New_York'],
      ['Orlando','FL',28.5383,-81.3792,'America/New_York'],['Las Vegas','NV',36.1699,-115.1398,'America/Los_Angeles'],
      ['Nashville','TN',36.1627,-86.7816,'America/Chicago'],['Charlotte','NC',35.2271,-80.8431,'America/New_York']
    ].map(([name,state,latitude,longitude,timezone]) => ({ name, state, latitude, longitude, timezone }))
  },
  sports: [
    { id: 'pickleball', name: 'Pickleball', enabled: true, label: 'Pickleball' },
    { id: 'badminton', name: 'Badminton', enabled: false, label: 'Badminton · Coming soon' },
    { id: 'tennis', name: 'Tennis', enabled: false, label: 'Tennis · Coming soon' },
    { id: 'table-tennis', name: 'Table Tennis', enabled: false, label: 'Table Tennis · Coming soon' },
    { id: 'cricket', name: 'Cricket', enabled: false, label: 'Cricket · Coming soon' },
    { id: 'football', name: 'Football', enabled: false, label: 'Football · Coming soon' }
  ]
};

export const countries = Object.values(regionConfig.countries);

export function countryFor(value) {
  if (value === 'INR') return regionConfig.countries.IN;
  if (value === 'USD') return regionConfig.countries.US;
  return regionConfig.countries[value] || null;
}

export function stateFor(country, stateCode) {
  return (regionConfig.states[country] || []).find(state => state.code === stateCode) || null;
}

export function cityFor(country, cityName) {
  return (regionConfig.cities[country] || []).find(city => city.name === cityName) || null;
}

export function validatePhone(phone, country) {
  const config = countryFor(country);
  if (!config) return false;
  const value = String(phone || '').trim();
  const digits = value.replace(/\D/g, '');
  if (config.code === 'IN') return /^(?:91)?[6-9]\d{9}$/.test(digits);
  return /^(?:1)?[2-9]\d{2}[2-9]\d{6}$/.test(digits);
}

export function validatePostalCode(postalCode, country) {
  const config = countryFor(country);
  return Boolean(config && new RegExp(config.postalPattern).test(String(postalCode || '').trim()));
}

export function maxEntryFeeMinor(country, env = (typeof process === 'undefined' ? {} : process.env)) {
  const config = countryFor(country);
  if (!config) return null;
  const key = config.code === 'IN' ? 'TOURNAMENT_MAX_FEE_INR_MINOR' : 'TOURNAMENT_MAX_FEE_USD_MINOR';
  const override = env?.[key];
  if (override === undefined || override === '') return config.maxEntryFeeMinor;
  if (!/^(0|[1-9]\d*)$/.test(String(override))) return config.maxEntryFeeMinor;
  const value = Number(override);
  return Number.isSafeInteger(value) ? value : config.maxEntryFeeMinor;
}

export function timezoneFor(country, value) {
  const config = countryFor(country);
  if (!config) return null;
  const allowed = new Set([config.defaultTimezone, ...(regionConfig.cities[config.code] || []).map(city => city.timezone)]);
  if (!allowed.has(value)) return null;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }).format(0); return value; }
  catch { return null; }
}

export function formatPhoneNumber(phone, country) {
  const config = countryFor(country);
  const value = String(phone || '').trim();
  const digits = value.replace(/\D/g, '');
  if (config?.code === 'IN' && /^(?:91)?[6-9]\d{9}$/.test(digits)) {
    const local = digits.slice(-10);
    return `+91 ${local.slice(0,5)} ${local.slice(5)}`;
  }
  if (config?.code === 'US' && /^(?:1)?[2-9]\d{2}[2-9]\d{6}$/.test(digits)) {
    const local = digits.slice(-10);
    return `+1 (${local.slice(0,3)}) ${local.slice(3,6)}-${local.slice(6)}`;
  }
  return value;
}

export function formatPostalCode(postalCode, country) {
  const config = countryFor(country);
  const value = String(postalCode || '').trim();
  if (config?.code === 'US') return value.replace(/^(\d{5})(\d{4})$/, '$1-$2');
  return value;
}

export function formatDistance(distanceKm, country) {
  const config = countryFor(country);
  const value = Number(distanceKm);
  if (!Number.isFinite(value)) throw new TypeError('Distance must be a finite number of kilometers.');
  const shown = config?.code === 'US' ? value * 0.621371 : value;
  const formatted = new Intl.NumberFormat(config?.locale || 'en-IN', { maximumFractionDigits: 1 }).format(shown);
  return `${formatted} ${config?.distanceUnit || 'km'}`;
}

export function formatMoney(amountMinor, currency) {
  const config = countryFor(currency);
  if (!config) throw new RangeError(`Unsupported currency: ${currency}`);
  const amount = typeof amountMinor === 'bigint' ? amountMinor : Number.isSafeInteger(amountMinor) ? BigInt(amountMinor) : null;
  if (amount === null) throw new TypeError('Money must be an integer amount in minor units.');
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const major = absolute / 100n;
  const minor = String(absolute % 100n).padStart(2, '0');
  const whole = new Intl.NumberFormat(config.locale, {
    style: 'currency', currency: config.currency, minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(major);
  const fraction = absolute % 100n === 0n ? '' : `${new Intl.NumberFormat(config.locale).formatToParts(1.1).find(part => part.type === 'decimal')?.value || '.'}${minor}`;
  return `${negative ? '-' : ''}${whole}${fraction}`;
}

export function formatTournamentDateTime(value, country, timezone) {
  const config = countryFor(country);
  if (!config) throw new RangeError(`Unsupported country: ${country}`);
  const city = typeof timezone === 'string' ? cityFor(config.code, timezone) : timezone;
  const zone = city?.timezone || timezone || config.defaultTimezone;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new TypeError('Date must be valid.');
  const parts = new Intl.DateTimeFormat(config.locale, {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
    timeZone: zone, timeZoneName: 'short'
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value || '';
  const dateText = config.code === 'IN'
    ? `${get('day')} ${get('month')} ${get('year')}`
    : `${get('month')} ${get('day')}, ${get('year')}`;
  return `${dateText}, ${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase()} ${get('timeZoneName')}`;
}

export function detectCountry({ locale = '', timezone = '' } = {}) {
  if (String(timezone).includes('Asia/Kolkata') || /^en-IN(?:-|$)/i.test(locale)) return 'IN';
  return 'US';
}

export function publicRegionConfig() {
  return JSON.parse(JSON.stringify(regionConfig));
}
