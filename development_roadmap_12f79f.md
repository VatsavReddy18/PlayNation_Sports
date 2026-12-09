# PLAYNATION phased implementation roadmap

This roadmap tracks the Core Tournament & Live Scoring Platform in implementation order. “Partial” means working code exists but one or more stated requirements below remain open. Do not treat the stage list as a completion claim.

| Stage | Scope | Current state | Evidence / open work |
|---:|---|---|---|
| 1 | Repository audit and architecture | Complete | Existing Node/SQLite/static UI retained; initial findings and data-preservation notes are in [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md). |
| 2 | Database and domain architecture | Complete with limits | Checksummed additive migrations 001–012; SQLite user, tournament and registration data preserved. Clubs, player statistics, match periods and dedicated result-dispute records are not fully modeled. |
| 3 | Sports catalog and scoring interfaces | Partial | 13 sports cataloged; 12 reducers are registered and `Other` is catalog-only. Rules are documented as subsets in `RULES_REFERENCES.md`; full governing-rule coverage is not claimed. |
| 4 | Tournament creation and organizer management | Partial | Wizard and persisted event details, lifecycle, divisions, visibility, approval, schedule, rules and contacts exist. Existing event editor does not yet expose every advanced creation field. |
| 5 | Player and team registration | Partial | Authenticated account registration, duplicate prevention across individual/team entries, age checks for known team members and invite acceptance, capacity/waitlists, team invitations and review exist. Tests cover team waitlist promotion on withdrawal. Team roster size/rules and richer eligibility policies remain open. |
| 6 | Fixture and bracket generation | Partial | Preview/publish, seeded single elimination, round robin/league, scheduling/audit and Swiss round-one plus verified-result-driven later pairing work. Double elimination, group-stage-to-knockout, ladder and King of the Court are not implemented yet. |
| 7 | Match engine and state management | Partial | Persisted fixtures, assignments, schedule edits, score history and sport interval states exist. Ready, walkover, disqualification, cancellation and abandonment workflows are not complete across all sports. |
| 8 | Cricket scoring | Partial | Innings, runs, wickets, balls, extras, batters/bowlers, target and result reducers exist with tests. Lineup/statistics and full laws coverage remain limited. |
| 9 | Football scoring | Partial | Goals, clock, periods, cards, substitutions and result flow are implemented and exercised through the API. Extra time and penalty shootout flow are not complete. |
| 10 | Badminton, tennis and pickleball scoring | Partial | Dedicated point/game/set reducers exist and tests cover representative win/deuce/service behavior; doubles/team participant detail and full rule variants remain open. |
| 11 | Remaining listed sports scoring | Partial | Basketball, volleyball, table tennis, squash, hockey, kabaddi and athletics reducers exist with scoped test coverage; each rule boundary is documented. |
| 12 | Referee and scorer dashboard | Partial | Assigned officials can start and score matches; quick controls cover common events and advanced event JSON is retained. Corrections, lineup setup and assignment management need a full mobile usability pass. |
| 13 | WebSocket live score delivery | Partial | Read-only snapshots and post-commit updates are exercised in integration tests. Reconnection recovery is implemented by resnapshotting but does not have a dedicated reconnect test; delivery is single-process. |
| 14 | Spectator Live Match Centre | Partial | Persisted live-match filter/list and match detail pages exist; filters include sport, tournament and city. Bracket/group views and browser visual/accessibility review remain. |
| 15 | Verification, standings and progression | Partial | Submitted results require authorized verification; verified results update standings and single-elimination winners. Swiss later rounds are paired from verified results. Group qualifiers, disputes, aggregate player/team statistics and wider correction cases remain. |
| 16 | Rankings and leaderboards | Partial | Verified-result-only player/team match ladders and athletics marks with saved snapshots/history exist. State, national, global, club and federation rankings are not implemented. |
| 17 | Notifications and administration | Partial | Inbox/preferences/follows, event/report/source/user/match admin views, audit rows and official assignment APIs exist. Organizer/referee verification, full dispute workflow, system-health reports and push/email/SMS are open. |
| 18 | Optional external event enrichment | Intentionally disabled | Source registry is manual-only until source terms/robots permission are reviewed. Internal tournament, fixture and scoring flows do not require external APIs. |
| 19 | Full testing, security review and bug fixing | In progress | Latest full `npm test`: 18/18 passed, including isolated migration preservation, payment settlement, and Swiss progression. Browser/device, concurrency/load, a11y and independent security reviews remain. |
| 20 | Paid registration and refunds | Partial | Razorpay individual-entry checkout, signature/capture verification, webhook idempotency, capacity reservations, payment history/reports, organizer refund-review UI and notifications are implemented. Checkout is disabled until test credentials are configured; no provider transaction/webhook was tested. Paid teams are unsupported and approved refunds require manual processing. |

## Acceptance path exercised

An organizer-created tournament can accept account-linked entries, review and approve them, confirm entrants, publish fixtures, schedule and assign a match, run an authorized football scorer workflow, deliver score changes over WebSockets, submit and verify results, update standings/rankings, and create later Swiss rounds from verified results. The integration test covers the tournament-to-second-Swiss-round path; it does not prove every listed sport, fixture format or match lifecycle is complete.

After every stage, inspect the actual code, run its targeted tests against an isolated database, fix failures, and update this roadmap before moving on. Existing `storage/playnation.sqlite` is the user's local data and must not be used for tests.
