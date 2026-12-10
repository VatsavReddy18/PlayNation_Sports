import { regionConfig } from './region-config.js';

const fictionalNames = {
  IN: ['Aarav Menon','Diya Bhat','Kabir Rao','Meera Iyer','Rehan Das','Anaya Kulkarni','Ishaan Pillai','Tara Shah','Dev Nair','Riya Kapoor','Arjun Bose','Nisha Reddy','Vihaan Joshi','Leela Thomas','Zoya Khan','Kiran Shetty','Maya Desai','Neil Varma','Aditi Sen','Rohan Mathew','Sana Qureshi','Yash Mehta','Ira Banerjee','Aman Gill','Kiara Dutta','Samir Naidu','Pia Fernandes','Om Prakash','Avni Sood','Ritvik Paul'],
  US: ['Casey Morgan','Riley Bennett','Jordan Ellis','Taylor Brooks','Avery Collins','Morgan Hayes','Quinn Parker','Reese Walker','Skylar Reed','Rowan Bailey','Emery Foster','Peyton Cruz','Dakota Lane','Cameron Blake','Sage Murphy','Finley James','Harper Wells','Logan Price','Arden Cole','Jamie Rivers','Kendall Stone','Micah Gray','Robin West','Ellis Ford','Drew Palmer','Noel Harper','Shiloh Dean','Milan Grant','Cory Banks','Ari Sutton']
};
const formats = ['singles','doubles','mixed-doubles'];
const levels = ['open','advanced','intermediate','beginner'];
export const periodNames = ['year','90days','all'];

function makeStats(points, plays, wins) {
  return { points, tournamentsPlayed: plays, wins, losses: plays - wins };
}

function buildCountry(country) {
  const cities = regionConfig.cities[country];
  return fictionalNames[country].map((name,index) => {
    const city = cities[index % cities.length];
    const plays = 3 + (index * 7) % 15;
    const wins = Math.floor(plays * (0.42 + (index % 5) * 0.08));
    const points = (country === 'IN' ? 1460 : 1510) - Math.floor(index / 2) * 23;
    const daysSincePlay = (index * 17 + (country === 'US' ? 9 : 3)) % 366;
    const yearPlays = Math.max(1, Math.round(plays * (0.55 + (index % 3) * 0.12)));
    const yearWins = Math.min(yearPlays, Math.round(yearPlays * wins / plays));
    const recentPlays = daysSincePlay <= 90 ? Math.max(1, Math.floor(yearPlays * 0.4)) : 0;
    const recentWins = recentPlays ? Math.min(recentPlays, Math.round(recentPlays * wins / plays)) : 0;
    return {
      id: `${country.toLowerCase()}-demo-${String(index + 1).padStart(2,'0')}`,
      name, city: city.name, state: city.state, country,
      formats: index < 12 || index % 6 === 0 ? [...formats] : [formats[index % 3],formats[(index + 1) % 3]],
      level: levels[index % levels.length], points, tournamentsPlayed: plays, wins, losses: plays - wins,
      previousRank: index === 0 ? 2 : index === 1 ? 1 : index + 1 + (index % 4 === 0 ? 2 : 0),
      rank: index + 1,
      periodStats: {
        year: makeStats(Math.max(1,Math.round(points * (0.68 + (index % 4) * 0.08))),yearPlays,yearWins),
        '90days': makeStats(recentPlays ? Math.max(1,Math.round(points * (0.18 + (index % 5) * 0.035))) : 0,recentPlays,recentWins),
        all: makeStats(points,plays,wins)
      },
      lastPlayedDaysAgo: daysSincePlay
    };
  });
}

export const demoPlayers = [...buildCountry('IN'),...buildCountry('US')];

export function rankPlayers(players) {
  const sorted = [...players].sort((a,b) => b.points - a.points || a.name.localeCompare(b.name));
  let rank = 0;
  let lastPoints;
  return sorted.map((player,index) => {
    if (player.points !== lastPoints) rank = index + 1;
    lastPoints = player.points;
    return { ...player, rank };
  });
}

export function getMovement(player) {
  if (player.previousRank == null) return 'new';
  if (player.rank < player.previousRank) return 'up';
  if (player.rank > player.previousRank) return 'down';
  return 'unchanged';
}

export function getRankings({ country = 'IN', state = '', city = '', format = '', level = '', period = 'year', query = '', page = 1, pageSize = 10, players = demoPlayers } = {}) {
  if (!['IN','US'].includes(country)) throw new RangeError('Choose India or the United States to view demo rankings.');
  const selectedPeriod = periodNames.includes(period) ? period : 'year';
  const validCities = new Set(regionConfig.cities[country].map(item => item.name));
  const selectedCity = validCities.has(city) ? city : '';
  const search = String(query).trim().toLocaleLowerCase();
  const eligiblePlayers = players.flatMap(player => {
    if (player.country !== country || (state && player.state !== state) || (selectedCity && player.city !== selectedCity)) return [];
    if (format && !player.formats.includes(format)) return [];
    if (level && player.level !== level) return [];
    if (search && !`${player.name} ${player.city} ${player.state}`.toLocaleLowerCase().includes(search)) return [];
    if (selectedPeriod === 'year' && player.lastPlayedDaysAgo > 365) return [];
    const stats = player.periodStats?.[selectedPeriod];
    if (!stats || !['points','tournamentsPlayed','wins','losses'].every(key => Number.isFinite(stats[key]) && stats[key] >= 0)) return [];
    if (selectedPeriod === '90days' && stats.tournamentsPlayed === 0) return [];
    const { periodStats: _periodStats, lastPlayedDaysAgo: _activity, ...publicPlayer } = player;
    return [{ ...publicPlayer, ...stats }];
  });
  const sorted = rankPlayers(eligiblePlayers);
  const safePageSize = Math.max(1,Math.min(50,Number.isInteger(Number(pageSize)) ? Number(pageSize) : 10));
  const safePage = Math.max(1,Number.isInteger(Number(page)) ? Number(page) : 1);
  const start = (safePage - 1) * safePageSize;
  return { items: sorted.slice(start,start + safePageSize), total: sorted.length, updatedAt: new Date().toISOString() };
}
