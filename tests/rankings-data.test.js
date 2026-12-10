import { demoPlayers, getRankings, rankPlayers } from '../playnation_all_in_one_app/components/rankings-data.js';

describe('region-aware demo rankings', () => {
  test.each(['IN','US'])('%s has 30 players for the default period', country => {
    expect(getRankings({ country, period: 'year', pageSize: 50 }).total).toBe(30);
  });

  test.each(['IN','US'])('%s has players for every offered format and level pairing', country => {
    for (const format of ['singles','doubles','mixed-doubles']) {
      for (const level of ['open','advanced','intermediate','beginner']) {
        expect(getRankings({ country, format, level, pageSize: 50 }).total).toBeGreaterThanOrEqual(3);
      }
    }
  });

  test('every player has complete finite period stats', () => {
    for (const player of demoPlayers) {
      for (const period of ['year','90days','all']) {
        const stats = player.periodStats[period];
        expect(['points','tournamentsPlayed','wins','losses'].every(key => Number.isFinite(stats[key]) && stats[key] >= 0)).toBe(true);
        expect(stats.wins + stats.losses).toBe(stats.tournamentsPlayed);
      }
    }
  });

  test.each(['IN','US'])('%s shorter periods contain no more players than all time', country => {
    const all = getRankings({ country, period: 'all', pageSize: 50 }).total;
    expect(getRankings({ country, period: 'year', pageSize: 50 }).total).toBeLessThanOrEqual(all);
    expect(getRankings({ country, period: '90days', pageSize: 50 }).total).toBeLessThanOrEqual(all);
  });

  test('impossible search produces an empty result', () => {
    expect(getRankings({ country: 'IN', query: 'Atlantis', pageSize: 50 }).total).toBe(0);
  });

  test('missing period values exclude that player and tied points share ranks', () => {
    const broken = { ...demoPlayers[0], periodStats: { ...demoPlayers[0].periodStats, year: undefined } };
    expect(getRankings({ country: broken.country, period: 'year', pageSize: 50, players: [broken] }).total).toBe(0);
    const ranked = rankPlayers([{ id: 'a', name: 'A', points: 9 }, { id: 'b', name: 'B', points: 9 }, { id: 'c', name: 'C', points: 4 }]);
    expect(ranked.map(player => player.rank)).toEqual([1,1,3]);
  });
});
