# PlayNation

PlayNation is a pickleball-first sports platform demo with tournament discovery, live scoring, rankings, player profiles, and host tools.

## Tech

- Custom Node.js HTTP server (`server.mjs`)
- SQLite database
- Static HTML, CSS, and JavaScript pages

## Run locally

1. Unzip the project and open a terminal in the folder containing `server.mjs` and `package.json`.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. If you need local settings, copy `.env.example` to `.env` and update the values for your machine. The shared archive may not include a local `.env` file.
4. Start the server:

   ```powershell
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000).

The shared archive does not include `storage/`, so the SQLite database starts empty. Create your own test account through Sign Up.

## Demo tournament data

To create a local demo host and six published pickleball tournaments across India and the United States, run:

```powershell
npm run seed:demo
```

The script refuses to run with `NODE_ENV=production` and is safe to run again. On its first run it prints a generated password for `demo.host@playnation.local`; save that password if you want to sign in as the demo host.

## Tests

Run API and unit tests:

```powershell
npm test -- --runInBand
```

Run browser tests:

```powershell
npm run test:e2e
```

If Playwright does not have a browser installed on your machine, install Chromium with `npx playwright install chromium`.

## Main routes

- `/` — Landing page
- `/login` — Sign in
- `/signup` — Create an account
- `/discover` — Discover tournaments
- `/tournaments/:id` — Tournament details
- `/live` — Live scoring demo
- `/rankings` — Rankings demo
- `/dashboard` — Player dashboard
- `/host` — Host console
- `/profile` — Account profile
