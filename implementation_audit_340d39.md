# PLAYNATION implementation audit

**Audit date:** 2026-12-08  
**Scope:** Task 1 in the user-approved 11-task sequence. No feature phase beyond audit and architecture is started in this pass.

## Repository and runtime

- The active `PLAYNATION` folder is a small plain JavaScript application. Its web client is static HTML/CSS/JS in `public/`; there is no React, Next.js, TypeScript, Expo or separate admin app.
- `server.mjs` is a single Node.js HTTP server. It serves the site and a small JSON API. Node 22's built-in `node:sqlite` is used for persistence; Node currently reports that API as experimental.
- `bcryptjs` is the only runtime npm dependency. There is no FastAPI/Python backend, PostgreSQL, Redis, job queue, WebSocket server, container setup or CI workflow in this folder.
- The `PLAYNATION` folder appears as untracked under the parent Desktop Git working tree; it is not an independently tracked repository. The parent tree contains unrelated files and changes, so later commits should be scoped deliberately.
- `data.zip` and its extracted `data/` directory hold an archived copy of the earlier prototype, including a separate SQLite database and WAL files. They were left untouched. The active runtime database is `storage/playnation.sqlite`.

## Existing implementation

### Event discovery and tournament registration

- `GET /api/tournaments` can filter records by sport and a text query.
- Four seeded records are stored in SQLite. The landing page labels the listing section **DEMO EVENTS**; they are illustrative sample data, not discovered real events.
- The static client also contains the same seed data and falls back to browser `localStorage` when run under VS Code Live Server. That fallback is demo-only.
- Event creation writes to SQLite and requires an authenticated `organizer` or `admin`. New public registrations receive `player`; `admin:promote` is a local bootstrap operation.
- Tournament registration accepts a name/email without requiring an account or linking the entry to a user. Capacity decrement and unique registration are protected by a SQLite transaction/constraint.
- The current database contains 4 tournaments and 1 registration. It also contains 1 user, profile, role assignment and active session. This report omits identity details; preserve the database and its user data.
- Task 3 adds event source identity, source and registration URLs, organizer ownership, verification state/time, deduplication, and a manual-only candidate-source registry. Public discovery filters out preserved legacy demo rows. Automated connectors remain disabled while source terms and robots rules are unverified; lifecycle update/cancel workflows remain for later event-management work.

### Authentication and profiles

- Signup, login, logout, current-user lookup, profile update, change-password, development password reset, session expiration, role checks and an admin role grant endpoint exist.
- Passwords are bcrypt hashed. Opaque sessions and reset tokens are stored as SHA-256 digests; the browser receives an HttpOnly SameSite cookie. Password-reset email and email verification are not implemented.
- The player dashboard is a profile summary, not a competition dashboard. The system has no player search, team profiles, organizer profile, audit coverage for all operations, account deletion, or privacy controls beyond not returning the hash.

### Sports, matches and data integrity

- Task 2 adds the versioned sports catalog; Task 5 adds persisted single-elimination and round-robin/league fixture engines. Tasks 6–7 add authorized score events for all listed sports except `Other`; coverage is a limited scorekeeping subset per [RULES_REFERENCES.md](RULES_REFERENCES.md). Task 8 provides a single-process WebSocket Live Match Centre with reconnect snapshots. Task 9 provides verified-result leaderboards and history snapshots with documented limitations. Additional fixture algorithms and production multi-instance delivery remain unimplemented.
- No external live-score data is imported. Match state comes from authorized, persisted referee/scorer events, with sport-specific reducers and verified-result state.
- Existing SQLite schema uses foreign keys, unique email/role/registration constraints, indexes, WAL, and a one-time version-1 JSON import. Numbered SQL migrations are now checksum-verified in `migration_history`; `schema_migrations` remains the legacy JSON import marker. Existing active data is preserved.

### Tests and operations

- Four Node test files cover tournaments, authentication, sport configuration, migration preservation, fixture algorithms and cricket/football scoring using temporary databases.
- There is no browser end-to-end, mobile, load, migration rollback, WebSocket, or independent security/accessibility test suite.
- `npm start` runs the backend. VS Code Go Live serves static frontend files, which now connect to the API on port 3000 with loopback-only credentialed CORS; both processes can run concurrently.
- Password reset tokens are returned only in development because no email provider is configured. Production hosting, HTTPS/reverse-proxy configuration, monitoring, backups and multi-instance operation are not prepared.

## Architecture proposal

Keep the current Node modular monolith for the next phases. It already serves the UI/API and SQLite persists the current product data; an immediate FastAPI/Next/PostgreSQL rewrite would add a second stack without improving the next concrete feature. Separate domain modules from the HTTP entry point as they are implemented. Add numbered, tested SQLite migrations and retain all current user/registration data. Consider a PostgreSQL migration only when deployment/concurrency needs justify it, with a tested export/import path.

Model event provenance explicitly: source type (official external, organizer, community), source URL/name, status/verification state, `last_verified_at`, timezone, and original submitted fields. Keep imported event facts separate from PLAYNATION tournament operations. Do not silently convert a community report into an official event or a referee-entered score into an external score.

Add sport definitions with stable IDs and versioned configurations, then sport-specific scoring adapters and validators. Store normalized match participants/periods/results plus validated sport-specific score events. Generate fixtures as deterministic domain services before adding live transport. Persist and authorize every score change first; publish WebSocket updates only from committed, ordered events. Calculate rankings only from verified results and retain the formula/version with history.

## Risks and decisions for later tasks

- Existing accounts and registrations are real persisted records; migrations must preserve them. Avoid test runs against `storage/playnation.sqlite`.
- Seeded tournament data is demo data. Do not advertise it as discovered or verified.
- Browser local-storage fallback is not shared with SQLite and must never be treated as account or official event state.
- Public registration is not account-linked; decide its compatibility/identity semantics when tournament management is built.
- SQLite/Node experimental API and one-process rate limiting are local-development choices, not production scale guarantees.
- Research/permission checks for external event sources belong to Task 3 before any automated collection is added.

## Task 2 result

Checksummed SQL migrations and a catalog-only sports configuration API are implemented. The active database still contains 1 user, 4 tournaments and 1 registration, alongside 13 sports. Tasks 3–11 remain pending in the roadmap.

## Task 1 result

Audit and architecture are complete. Tasks 2?6 have now been implemented; Tasks 7?11 remain pending in the phased roadmap.


## Task 3 result

Source registry and organizer submission are available. Candidate sites are attribution-only/manual until their permissions can be confirmed. No external events are populated from search snippets or treated as live data; legacy sample rows remain stored but are hidden from public discovery.

## Task 4 result

Organizers now own their submitted tournaments and can edit event details, create divisions, review entries, reject/withdraw registrations, and manage rosters. Individual registrations and team entries retain pending/approved/waitlisted/rejected states; capacity changes promote waitlisted players in order. Authorization is checked on the server for each organizer action.

## Task 5 result

Fixture generations persist a participant snapshot and algorithm version. Round-robin/league and seeded single-elimination are deterministic and repeat requests are idempotent. Unsupported configured formats return an explicit error; match scoring and advancement after results are not implemented yet.


## Task 6 result

Cricket and football event reducers are wired to assigned scorers/referees. Score changes are append-only, version-checked, idempotent, correctable by a referee through event replay and locked behind result verification. Score rule boundaries and authoritative MCC/IFAB references are documented in `RULES_REFERENCES.md`. Real-time transport remains Task 8.

## Tasks 7–10 result

The current implementation also includes the documented partial scoring adapters, a single-process WebSocket Match Centre, verified-result rankings and snapshots, and an in-app notification inbox. Users can follow supported sports, teams, players, tournaments and organizers; configure alert categories; and read or clear notifications. Admin APIs and `/admin.html` cover users, event verification, sources, community reports and recent matches. Moderation changes are audited. Clubs are not modeled yet, notifications are in-app only, and external source collection remains disabled pending permission review.

## Task 11 final audit

The latest full test pass is recorded in [TESTING_REPORT.md](TESTING_REPORT.md). It uses isolated temporary SQLite files, and migration coverage confirms the pre-existing account, event and registration rows survive all migrations. Keep Go Live open for static frontend delivery and run/restart the Node API separately; the frontend targets port 3000 by default. Browser automation, mobile devices, load testing, independent security/a11y review, and production multi-instance behavior are outside the validated local test scope.

## Paid registration continuation

The payment continuation adds migration 012, Razorpay test-mode order creation and server-side payment verification, signed/deduplicated webhook processing, capacity reservations with expiry, payment history/reports, and organizer-visible refund-request review with notifications. Paid entries cannot be created through the free registration route. Payment attempts update from authorized to captured without reassigning a provider payment ID to a different order. A disabled-payment API regression was also fixed so a payment response does not fall through to a second HTTP response and terminate the server.

Razorpay credentials were not supplied. No real/test provider transaction or externally reachable webhook delivery has been run. Checkout remains disabled without the full credential set; paid team registration is unsupported and refund approval is manual follow-up, not a gateway refund. Full-suite evidence and remaining limits are in [TESTING_REPORT.md](TESTING_REPORT.md).
