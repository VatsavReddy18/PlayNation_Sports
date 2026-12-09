# Project architecture

See [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md) for the codebase inventory and current limits. This document records the direction after Task 1.

## Current architecture

The active app is a Node.js 22 modular-monolith candidate: one HTTP server serves static HTML/CSS/JS and JSON endpoints; SQLite stores users, roles, sessions, player profiles, tournaments and registrations. `auth.mjs` contains session/auth behavior, `database.mjs` owns schema/bootstrap/import, and `server.mjs` dispatches HTTP routes. The frontend is a static page with an explicit demo fallback. The archived pre-auth copy under `data/` and `data.zip` is not part of the runtime and must be preserved.

## Architecture decisions

1. **Keep the existing stack during near-term phases.** Implement the next capabilities in the Node/SQLite app; do not add a parallel FastAPI, Next.js or database stack before a measured need.
2. **Separate domain behavior from transport.** Add small modules for sports/rules, events/sources, tournaments, fixtures, scoring, results/rankings and notifications as each phase begins.
3. **Keep provenance and verification first-class.** External official data, organizer submissions, community reports and PLAYNATION-entered scores must have distinct source/verification labels and audit history.
4. **Use sport-specific rule adapters.** Shared match lifecycle and participant structures can be common, but validation and result calculation belong to sport-specific configurations/engines.
5. **Persist before broadcasting.** Match event writes, deduplication/version checks and authorization precede WebSocket broadcasts.
6. **Migrate data additively.** Introduce numbered schema migrations, export/import checks and rollback plans. Preserve the existing SQLite database, registrations, accounts and archive copies.
7. **Keep local development zero-cost.** External event connectors, email, maps and push providers remain optional. Do not scrape sources until access terms and permission are reviewed.

## Conceptual modules

- Identity and roles (implemented locally; email verification/deletion remain open).
- Sports catalog and versioned configurations (not implemented).
- Event discovery, provenance and verification (not implemented; current rows are demo seeds).
- Tournament events, registrations, teams and organizer operations (basic event/registration only).
- Fixture generation and match lifecycle (not implemented).
- Sport-specific scoring and result verification (not implemented).
- Rankings and history (not implemented).
- Notifications, moderation and administration (not implemented beyond role grant).
- Facilities and bookings (not implemented).

## Target data flow

```mermaid
flowchart LR
  Source[Official source / organizer / community] --> Intake[Validated event intake]
  Intake --> Provenance[Event + source + verification history]
  Provenance --> Discovery[Public discovery]
  Organizer[Authorized organizer] --> Tournament[Tournament + registrations]
  Tournament --> Fixture[Deterministic fixtures]
  Fixture --> Match[Sport-specific match]
  Scorer[Authorized referee / scorer] --> Score[Validated score events]
  Score --> Persist[(SQLite initially; future DB by migration)]
  Persist --> Verify[Result verification]
  Verify --> Rank[Reproducible sport ranking]
  Persist --> Live[WebSocket update after commit]
```

## Migration choice

Keep SQLite for the local staged build. Before production or multiple app instances, evaluate PostgreSQL and migrate with tested row counts, constraints and rollback. Node's built-in `node:sqlite` currently emits an experimental warning, which is a known runtime limitation. Avoid switching backend languages/frameworks during the audit or sports configuration phase unless a concrete blocker appears.
