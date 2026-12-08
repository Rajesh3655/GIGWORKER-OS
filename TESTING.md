# Testing

| Command | Scope |
| --- | --- |
| `npm run typecheck` | Strict application and test TypeScript |
| `npm run lint` | Expo ESLint |
| `npm test` | Financial math, CSV, dates, reports, and migration behavior in embedded PostgreSQL |
| `npm run build:check` | JavaScript production exports for Android, iOS and web |
| `npm run test:supabase` | Real local OTP, authenticated database requests, private receipt isolation, and Edge Function deletion |
| `npm run test:web` | Headless browser against the app and the real local database |

Start a fresh disposable local Supabase stack before the browser test, then create `.env.local` with `npm run db:env` and run `npm run web` in a separate terminal. The browser test uses the first OTP fixture and expects it to have no profile or ledger. Set `CHROMIUM_PATH` to an installed Chromium binary, or run `npx playwright install chromium`. Run the Supabase test separately from the browser test to avoid OTP resend throttling on the shared test number.

The embedded PostgreSQL tests use minimal Auth and Storage fixtures. The Supabase integration test exercises the actual services. Native smoke checks and store builds require development or production signing and suitable devices.
