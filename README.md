# GigWorker OS

An Expo app for Indian gig workers to track earnings across platforms, record work expenses and see take-home pay by day, week and month. The app uses a Supabase account and records, including in local development.

## Start locally

1. Install Node.js 20.19.4 or later, npm, Docker and Supabase CLI. The local stack is configured for Supabase CLI 2.75.0 and PostgreSQL 17.
2. Run `npm ci` and `npm run db:start`.
3. Run `npm run db:env` to create `.env.local` for the local stack. The command preserves an existing file.
4. Run `npm run web` for web or `npm start` for the Expo development server.
5. Use the local OTP fixtures described in [Database setup](DATABASE_SETUP.md) or configure a hosted Supabase project.

## How the tracker works

After sign-in, select your work platforms and primary platform. Add earnings and expenses manually, or import earnings with the CSV template. Check each date in Calendar and mark expenses complete once you have recorded all costs for that date. Estimates and unreviewed days produce provisional profit. Platform margins include assigned expenses. Shared expenses count once in all-platform results.

Routes are in `app/`, workflow screens are in `features/`, and shared UI is in `components/`. The finance engine keeps all money in integer paise and handles dates as calendar days in India. Supabase migrations and Edge Functions are in `supabase/`.

- [Environment configuration](ENVIRONMENT.md)
- [Database and authentication](DATABASE_SETUP.md)
- [Testing](TESTING.md)
- [Integrations and costs](INTEGRATIONS.md)
- [Android and iOS deployment](DEPLOYMENT.md)
- [Privacy](PRIVACY.md)
