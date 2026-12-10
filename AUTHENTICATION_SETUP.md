# PlayNation Authentication Setup

## Architecture

PlayNation uses the existing custom `node:http` server in `server.mjs`, SQLite via `node:sqlite`, and same-origin JSON APIs. Authentication is backed by a single `users` row and the existing `sessions` table. Session secrets are random, HttpOnly cookies; only SHA-256 hashes of session values are stored in SQLite. Passwords use the existing `bcryptjs` integration. No token is stored in browser local storage.

Migration `004_auth_accounts.sql` preserves user IDs and existing foreign-key relationships while allowing provider-only accounts to have no email or password. It creates provider identities, one-time password-reset/email-verification tokens, phone-verification challenges, OAuth transaction storage, and authentication audit rows. Existing email/password accounts are marked email-verified during migration so they can continue signing in without an unexpected verification lockout. New email accounts start unverified. Existing applied migration files 001–003 are not changed.

The migration runner temporarily disables foreign-key enforcement only around the users-table rebuild, checks `PRAGMA foreign_key_check` before commit, rolls back on violations, and restores foreign-key enforcement. Migrations are exercised by the temporary-database Jest tests; do not run migrations on a production database without first taking and validating a backup.

## Current API

Existing routes remain available:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | Create email/password player or host account and session |
| POST | `/api/auth/login` | Verify email/password and create session |
| POST | `/api/auth/logout` | Revoke the current session |
| GET | `/api/auth/me` | Get the current user |
| GET/PATCH | `/api/auth/profile` | Read or update the current profile |
| POST | `/api/v1/hosts/upgrade` | Complete the existing host onboarding |

Additional routes:

| Method | Endpoint | Current behavior |
|---|---|---|
| POST | `/api/auth/forgot-password` | Requests an email reset link; returns a clear 503 until a mail transport is configured |
| POST | `/api/auth/reset-password` | Consumes a single-use, 20-minute token, updates bcrypt hash and revokes all sessions |
| POST | `/api/auth/email/send-verification` | Sends a 24-hour verification link when an email transport is configured |
| POST | `/api/auth/email/verify` | Consumes a single-use email-verification token |
| POST | `/api/auth/phone/send-otp` | Starts Twilio Verify for an India or US number when configured |
| POST | `/api/auth/phone/verify-otp` | Checks the provider code, creates/signs in a phone account, and issues the standard session |
| GET | `/api/auth/accounts` | Lists sign-in methods for the current user |
| POST | `/api/auth/accounts/link/start` | Starts verified phone linking; requires a session created within 10 minutes |
| POST | `/api/auth/accounts/unlink` | Removes a linked method after a recent session; email removal also requires the current password |
| POST | `/api/auth/change-password` | Changes the password and revokes other sessions |
| POST | `/api/auth/logout-all` | Revokes all sessions |

Phone OTP values are never stored. Challenges expire after 10 minutes, have a 60-second resend cooldown and are limited to five verification attempts. Phone numbers are validated against the shared India/US region configuration and sent to Twilio in E.164 form. An existing unverified profile phone is not treated as proof of ownership. A newly created phone account is initially a player and goes through profile completion or the existing host registration route.

## Environment variables

Copy `.env.example` to `.env` and fill only credentials for providers you have configured. Never commit `.env` or provider private keys.

- `APP_BASE_URL`: trusted public application origin used to build email links.
- `ADMIN_EMAILS`: comma-separated addresses. Startup promotion and email-verification promotion require a verified email; the client cannot request the admin role.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`: reserved for Google OIDC.
- `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_REDIRECT_URI`: reserved for Apple Sign in.
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`: Twilio Verify configuration. Use a private `.env` and restrict Verify geo permissions to supported destinations.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: reserved for email verification and recovery delivery.

### Provider availability

The Twilio Verify adapter is implemented and can be exercised with a mocked provider in tests. Real SMS delivery requires valid Twilio credentials and an enabled Verify service. Google and Apple OIDC are not implemented yet. Email token handling is implemented, but production SMTP delivery is not wired: the requested maintained `openid-client` and `nodemailer` packages could not be fetched because npm returned `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. TLS verification was not disabled. Until a secure package install is available, forgot-password and email-verification delivery return an explicit unavailable response; they do not display a fake success or expose reset tokens.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `NODE_ENV=development`, `PORT=3000`, and `PLAYNATION_DB_FILE=storage/playnation.sqlite`.
3. Run `npm start` and open `http://localhost:3000`.
4. Use `/login`, `/signup`, `/phone`, `/forgot-password`, `/reset-password`, `/verify-email`, and `/profile` for the current account flows.

## Testing

- Full backend suite: `npm test -- --runInBand`
- Browser suite: `npm run test:e2e`

OTP and email delivery tests use injected mock adapters. They do not send real messages or codes. A successful mock test is not a production provider certification.

## Session and security notes

- Normal sessions last 24 hours; Remember Me sessions last 30 days.
- Cookies are HttpOnly, SameSite=Lax, and Secure in production.
- Password reset tokens are random, hashed at rest, single-use, and expire after 20 minutes. Reset revokes every session.
- Email verification tokens are random, hashed at rest, single-use, and expire after 24 hours.
- Existing legacy email accounts are treated as verified for compatibility. New email accounts are not considered verified until token confirmation.
- The built-in rate limiter is in-memory and per process. Production deployments with multiple workers need shared persistent rate-limit storage and monitoring.
- Review CSRF and trusted-origin configuration for the deployment topology. Set exact `CORS_ORIGINS`; do not use wildcard origins with credentialed requests.
- Configure HTTPS, secure backups, key rotation, alerting, and tested restore procedures before production use.

## Remaining provider setup

Google and Apple provider flows, account linking for those providers, real SMTP delivery, and end-to-end provider browser tests remain unfinished. The `.env.example` provider settings are placeholders only; adding credentials does not enable those integrations yet. Configure OAuth callback URLs only after the matching server callbacks have been implemented and tested.
