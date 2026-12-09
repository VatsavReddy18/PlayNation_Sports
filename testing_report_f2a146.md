# Testing report

## Current status

`npm test` runs five Node test files. The API integration test starts the server against a temporary SQLite file and random port, so it does not modify local demo data. The suite checks tournament creation/registration; logged-out route protection; valid registration; duplicate email; invalid email; mismatched/weak password; terms requirement; role injection; bcrypt persistence; signup session; login success/failure; authenticated profile update; HTTPS image URL validation; admin route authorization; remember cookie age; session expiry; password reset success, expiry and single-use; and logout invalidation.

Latest verification: **18 tests passed, 0 failed** (`npm test`). Coverage includes localhost frontend-to-API routing and portable page links; credentialed CORS; sport reducers and registered engines; authorized initial WebSocket snapshots and post-commit match start, goal and correction broadcasts; verified-result-only rankings; tournament, registration, fixture and result workflows; notifications and administration; migration preservation; Razorpay signatures, provider order payloads, payment settlement, webhook idempotency, expiry, attempt updates and payment-ID ownership. The API test also covers team-member age checks, duplicate entries across individual and team registration, invite acceptance only while registration is open, promotion of a waitlisted team after withdrawal, disabled-payment server stability, and refund-request authorization/review without issuing a gateway refund. `node:sqlite` emits an experimental warning on Node 22.

## Known gaps

- No browser automation, mobile device, load, or independent security/a11y assessment has been run.
- In-app updates are persisted only; no push, email or SMS delivery is configured. Clubs do not have a data model, so they cannot be followed.
- The persisted `storage/playnation.sqlite` file is user data; the current test run used only temporary databases and did not open or modify it.
- The match page was inspected in Chrome, and the WebSocket integration path was exercised in tests; a real tournament fixture has not yet been opened in the browser.
- Password reset email is not delivered; local development returns a reset token in the API response only.
- SQLite is a local, single-process database. Production multi-instance operation and migration tooling remain outstanding.
- Razorpay credentials were not supplied, so no provider checkout, real/test transaction, public webhook delivery, or browser checkout was exercised. The provider API is mocked in unit tests.
- Paid team checkout is unsupported. Refund requests and organizer decisions are recorded, but approved refunds require manual processing; PLAYNATION does not issue refunds.
