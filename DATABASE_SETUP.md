# Database setup

## Local workflow

Run `npm run db:start`. The Supabase CLI applies the migrations to a fresh local stack. Run `npm run db:env` once to write Expo’s public settings. Local phone sign-in uses two fictional fixtures. Use mobile number `9000000001` with code `135790`, or `9000000002` with code `246802`. Fixed codes and placeholder SMS configuration in `supabase/config.toml` are for isolated local development.

If changing a migration during greenfield development, use `supabase db reset` only on a disposable local database. That resets existing local records.

## Hosted workflow

1. Create a Supabase project, sign in with `supabase login`, and link it via `supabase link --project-ref YOUR_PROJECT_REF`.
2. Review the SQL and run `supabase db push`.
3. In Supabase Auth, enable phone sign-in and enable signup if the product is open to new users. Connect a supported SMS provider and test OTP delivery on Indian mobile networks. Confirm sender and template requirements with the provider. Enable suitable abuse controls before a public rollout.
4. Run `supabase functions deploy delete-account`. Optionally deploy `assistant-intent` and add `OPENAI_API_KEY` through Supabase secrets. The functions verify the caller with Supabase Auth.
5. Configure the Expo project URL and publishable key and run the workflows in [Testing](TESTING.md).

RLS covers profiles, platforms, earnings, expenses, imports, day reviews and object storage. Composite ownership keys protect references even when a caller guesses another account’s platform ID. The private receipts bucket limits files to supported image types and 5 MB. Expense review is cleared after a ledger change. CSV imports insert rows and their import history in one database transaction.
