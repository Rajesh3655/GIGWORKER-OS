# Environment configuration

Use Node.js 20.19.4 or later. Node 22 LTS is suitable. Run `npm ci` to install from the lockfile.

| Name | Location | Purpose |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Expo environment | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Expo environment | Publishable or legacy anon key. The database enforces per-account access. |
| `OPENAI_API_KEY` | Supabase Edge Function secrets | Optional free-text question classification |
| `OPENAI_ASSISTANT_MODEL` | Supabase Edge Function secrets | Optional classification model override |

Configure public values in `.env.local` for development and EAS environments for builds. Expo embeds the public values into the client bundle. Supabase injects `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` server-side for functions. Configure SMS provider credentials in Supabase Auth settings.

The local stack listens on port 54321. Web uses port 3000. The bundled public API URL must be reachable from the device actually running the app. For the Android emulator, create the local environment with `GIGWORKER_LOCAL_API_URL=http://10.0.2.2:54321 npm run db:env`. For a physical device, use a hosted development project unless you explicitly expose a development endpoint on your network.

Cloud machines with a restricted egress policy can use `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io` for Supabase CLI 2.75.0 to pull official Docker Hub images. If the home folder is read-only, use an npm cache under the workspace with `npm ci --cache /workspace/.gigworker-cache/npm`.

### Low-disk Codex Cloud setup

If the Supabase CLI PostgreSQL image exceeds the machine’s Docker quota, use `npm run db:cloud -- --install` once to cache the smaller stack, followed by `npm run db:cloud` in a dedicated terminal. This development-only command runs PostgreSQL, GoTrue, PostgREST, Storage, and the project’s two Edge Functions behind a loopback gateway. It applies the repository’s migrations and creates the public Expo environment if needed. Then run `EXPO_OFFLINE=1 npm run web` in a second terminal. The local OTP fixtures stay the same.
