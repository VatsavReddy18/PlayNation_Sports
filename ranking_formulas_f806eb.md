# PLAYNATION leaderboard methods

These are transparent platform leaderboards, not official federation rankings or ratings. Only rows in `verified_results` with status `verified` are eligible. Pending submissions, corrected-but-unverified results, community reports, and events marked as demo are excluded.

## Verified match outcome ladder

Used for team and head-to-head individual sports that have a verified winner or draw.

- Win: 3 points, one win.
- Draw: 1 point per competitor, one draw.
- Loss: 0 points, one loss.
- Sort: points, wins, win rate, fewer losses, then stable participant ID. Competitors with identical points, wins, draws and losses share a rank.
- Scope: all verified PLAYNATION match results for that sport, or `city_events` filtered by tournament host city. There is no recency multiplier or guessed result.

This simple ladder applies until enough verified results and competition-specific rules exist to justify sport-specific Elo, season points, or federation formulas. It does not claim to be a federation ranking.

## Athletics event leaderboard

An event name is required, and only performances in that named event are considered. Lower verified time ranks first; higher verified distance, height or points ranks first. Each athlete's best verified mark is used. Different disciplines are never combined. The event reducer does not compute World Athletics ranking points, wind adjustments or combined-event tables.

## API and history

- `GET /api/rankings?sport=football` calculates the current leaderboard from verified results. Sports that allow both individuals and teams require `participantType=individual` or `participantType=team`.
- `GET /api/rankings?sport=athletics&eventName=100m` requires a discipline name.
- Add `city=Pune` to filter to competitions hosted in that city. This is not a ranking of residents of Pune.
- An administrator can persist an auditable snapshot with `POST /api/admin/rankings/rebuild`. The system stores the formula version, inputs, time, actor and ranked entries. `GET /api/rankings/history` and `GET /api/rankings/history/{snapshotId}` read that history.

City scope is supported because event records have a city field. Player home-city, state, club, national and global coverage is not complete enough to publish as a ranking scope. An empty result means no verified results are available; the app does not create synthetic participants, wins or points.
