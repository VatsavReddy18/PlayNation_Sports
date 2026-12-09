# PLAYNATION

**ONE PLATFORM. EVERY SPORT. EVERY PLAYER.**

PLAYNATION is an early local development build of a multi-sport community product. It includes responsive tournament discovery, event creation, registration, and account authentication backed by SQLite. It runs locally without paid services; bcryptjs is a free, open-source password hashing dependency.

## Run locally

Requires Node.js 22.13 or newer.

```sh
npm start
```

Open http://localhost:3000. `npm run dev` restarts the server when files change. Copy `.env.example` to `.env` for optional settings; the npm scripts load it automatically. The app stores users, profiles, roles, sessions, reset tokens, tournaments and registrations in `storage/playnation.sqlite`. The existing JSON data is imported non-destructively on first startup and is left in place as a backup. Seeded tournaments are labeled as demo events.

VS Code **Go Live** can serve the frontend at its own localhost port (for example, `http://localhost:5500`). Keep it open and run `npm start` in a separate terminal; the frontend connects to the PLAYNATION API at `http://localhost:3000`, including real account authentication and shared data. In development, the API accepts credentialed browser requests from other ports on the same localhost hostname. You can also use the app directly at **http://localhost:3000**. Static files alone cannot provide server-backed accounts.

To provision the first administrator, first create that account through signup, then run `npm run admin:promote -- user@example.com` from this folder. Public signup always assigns `player` and ignores requested roles.

## Current scope

- Browse sourced and organizer-submitted events by sport and text. Legacy sample rows remain stored but are hidden from public discovery.
- Submit a real event as an authenticated organizer/admin. Submissions retain source attribution and are labeled unverified until checked.
- Manage organizer-owned events, divisions, team rosters and invitations; review individual registrations and use a persisted waitlist when capacity is full.
- Generate persisted round-robin, league and single-elimination fixtures from approved entries; configured formats without a verified generator are rejected explicitly.
- Record authorized score events for cricket, football, basketball, tennis, badminton, pickleball, volleyball, table tennis, squash, hockey, kabaddi and athletics, with correction history, score versions and result verification. Each sport supports only the scoring subset documented in [RULES_REFERENCES.md](RULES_REFERENCES.md); `Other` is not score-enabled.
- View and reconnect to persisted live match state at `/match.html?id=<match-id>`. Spectator WebSockets receive post-commit score updates, and the page labels PLAYNATION score origin and result verification state.
- Browse result-backed leaderboards at `/rankings.html` or `/api/rankings`; rankings only use verified results and preserve administrator-created snapshots. Formula and coverage limits are in [RANKING_FORMULAS.md](RANKING_FORMULAS.md).
- View API health at `/api/health`, tournament data at `/api/tournaments`, and versioned sport configurations at `/api/sports` and `/api/sports/:slug`.

Automated external event collection is disabled while source terms/robots permissions are unverified. Paid individual-entry checkout has a Razorpay integration but remains disabled without all three credentials; paid team checkout is not supported. Refunds are requests for manual processing, not automatic payouts. See [SETUP_GUIDE.md](SETUP_GUIDE.md) for test-mode setup and [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) for partial/future scope.

The current repository audit, testing limits and phased execution status are in [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md), [TESTING_REPORT.md](TESTING_REPORT.md) and [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).
