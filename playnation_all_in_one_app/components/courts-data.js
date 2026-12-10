import { regionConfig } from './region-config.js';

const venues = {
  IN: ['Bengaluru','Mumbai','Pune','Hyderabad','Delhi NCR','Chennai'],
  US: ['New York','Los Angeles','Chicago','Austin','Seattle','Boston']
};

export function getCourts(country = 'IN', city = '') {
  const config = regionConfig.countries[country];
  if (!config) return [];
  return venues[country].filter(name => !city || city === name).map((name, index) => ({
    id: `${country.toLowerCase()}-court-${index + 1}`, name: `${name} Pickleball Center`, city: name,
    country, sport: 'Pickleball', courts: 4 + index % 3, surface: ['Outdoor hard court','Indoor court','Community sports complex'][index % 3],
    image: `/playnation_all_in_one_app/components/court-${['outdoor','indoor','community'][index % 3]}.webp`,
    price: country === 'IN' ? `From ₹${500 + index * 100}/hr` : `From $${20 + index * 5}/hr`, unit: config.distanceUnit
  }));
}
