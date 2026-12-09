# Setup guide

1. Install Node.js 22.13+ and run `npm install` from this directory.
2. Optionally copy `.env.example` to `.env` and set local configuration. The `npm start` and `npm run dev` scripts load `.env` when present. The API listens on `http://localhost:3000` by default; SQLite tables are created automatically and existing tournament JSON is imported without deletion.
3. Either open `http://localhost:3000` or leave VS Code Go Live serving the frontend on any localhost port. Go Live and the Node API run side by side; the frontend automatically connects to port 3000 for account and application data. Set `window.PLAYNATION_API_BASE` before `api-client.js` only when the backend uses a different port.
4. To promote the first administrator, create an account, then use `npm run admin:promote -- user@example.com`.

Optional environment variables: `PORT` (default 3000), `NODE_ENV` (`development` or `production`; production adds `Secure` to session cookies), and `PLAYNATION_DB_FILE` (override SQLite path). For a non-default `PORT`, configure the frontend API base as described above.

## Razorpay test checkout

Paid individual registration stays disabled until all three test credentials are supplied in `.env`: `RAZORPAY_MODE=test`, `RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Obtain test keys from the Razorpay dashboard; keep the secret values private and never commit `.env`. Restart the app after changing credentials. Checkout orders and payment confirmation are handled server-side.

Configure the Razorpay webhook callback to `https://<publicly-reachable-host>/api/payments/razorpay/webhook` and subscribe to payment authorized, captured and failed events. Razorpay cannot deliver webhooks directly to localhost; use a trusted tunnel or public test endpoint for webhook testing. No credentials or real payment have been verified in this workspace. Paid team checkout is not implemented, and an approved refund request still requires manual processing in Razorpay.

No external service is required for free registrations or local development. PostgreSQL, Docker and Expo are not configured in this build.
