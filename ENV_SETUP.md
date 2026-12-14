# ARAFAT SHOP - Environment Setup & Migration Guide

Audit date: 2026-11-26. Source of truth: every `process.env` / `import.meta.env` use in `src/`, `vite.config.ts`, `drizzle.config.ts`, plus the project's stored secret list (names only).

> Honest limit: stored secret VALUES cannot be read by anyone inside Lovable (including the editor, the agent, or an export). No credential was changed, rotated or deleted in this audit. Section 4 gives the retrieval/regeneration path for every one.

## 1. Inventory

| Variable | Class | Where used (file) | Needed to self-host? |
|---|---|---|---|
| `VITE_SUPABASE_URL` | PUBLIC frontend | `integrations/supabase/client.ts` | Yes |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | PUBLIC frontend (database credential, RLS-limited) | same | Yes |
| `VITE_SUPABASE_PROJECT_ID` | PUBLIC frontend | generated | Optional |
| `SUPABASE_URL` | Database (server copy) | `client.server.ts`, `auth-middleware.ts`, `catalog/recent-orders/home-sections/api-docs.functions.ts`, `sitemap[.]xml.ts`, `turnstile.functions.ts` | Yes |
| `SUPABASE_PUBLISHABLE_KEY` (`SUPABASE_ANON_KEY` fallback) | Database (server copy) | same | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Database credential - PRIVATE, bypasses RLS | `integrations/supabase/client.server.ts` (used by almost all `*.server.ts`) | Yes |
| `ADMIN_PANEL_PASSWORD_HASH` | Authentication secret | `lib/admin-crypto.ts` | Yes (or the plain one) |
| `ADMIN_PANEL_PASSWORD` | Authentication secret (legacy fallback) | `lib/admin-crypto.ts` | No if hash set |
| `ADMIN_SESSION_SECRET` | Authentication secret (cookie encryption) | `lib/admin.server.ts` | Yes |
| `NAGORIKPAY_API_KEY` | Third-party API credential | `lib/gateway.server.ts` | Yes |
| `NAGORIKPAY_WEBHOOK_SECRET` | Webhook secret | `routes/api/public/nagorikpay.ts` | Recommended (falls back to API key) |
| `FIREBASE_DATABASE_URL` | Database credential | `lib/firebase.server.ts` | Yes |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Database credential - PRIVATE (private_key) | `lib/firebase.server.ts` | Yes |
| `TG_LOG_BOT_TOKEN` | Third-party API credential; also derives Telegram webhook secret | `lib/tg-log.server.ts`, `routes/api/public/tg-log.ts` | Yes |
| `TG_LOG_CHAT_ID` | Config / owner identity | `tg-log`, `stuck-orders`, `spam`, `autolike-report` | Yes |
| `CLOUDFLARE_TURNSTILE_SECRET_KEY` | Third-party API credential | `lib/turnstile.server.ts` | Yes |
| `INNGEST_SIGNING_KEY` | Webhook/auth secret (verifies Inngest calls) | `routes/api/public/inngest.ts` | Yes |
| `INNGEST_EVENT_KEY` | Third-party API credential (NEW, self-host path) | `lib/like-queue.server.ts` `sendInngestEvent` | Yes (self-host) |
| `INNGEST_API_KEY` | Lovable-connector key | `like-queue.server.ts` (gateway fallback) | No |
| `SMS_API_KEY` | Third-party API credential | `lib/sms.server.ts` | Yes if SMS sold |
| `TCP_PANEL_ADMIN_ID` | Third-party API credential | `lib/tcp-bot.functions.ts` | Yes if TCP bot sold |
| `LOVABLE_CRON_SECRET` (+`_PREVIOUS`) | Auth secret for cron endpoint | `integrations/supabase/cron-auth.ts` -> `api/public/jobs/auto-like.ts` | Yes if you call that endpoint |
| `LOVABLE_API_KEY` | Lovable-only | gateway fallback, `lib/email-templates/*`, `routes/lovable/email/*` | No (replace email, see 6) |
| `LOVABLE_SEND_URL` | Lovable-only | email routes | No |
| `LOVABLE_DB_MIGRATION_URL` | Lovable-only | `drizzle.config.ts` | No |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_API_KEY` | Ops only, NOT read by app code | - | No |
| `GOOGLE_SEARCH_CONSOLE_API_KEY` | Connector only, NOT read by app code | - | No |
| `INFO_API_URL` | Stored but no reference in `src/` | - | No |
| `ARAFAT_API_KEY` | Only appears inside API-docs sample text for customers | - | No |

Hard-coded values found (all non-secret): Turnstile SITE key in `components/Turnstile.tsx` (public by design); owner e-mail and owner Telegram ID in `lib/admin.server.ts` (identity, not a credential - change if ownership changes); allowed origins in `turnstile.functions.ts`; sender domain `notify.example.com` in email files. A regex scan of `src/`, `drizzle/`, `public/` found NO API keys, JWTs, private keys or tokens in source.

## 2. External services

Supabase (Postgres + Auth), Firebase Realtime Database, NagorikPay (payments), Telegram Bot API, Cloudflare (DNS/WAF/Turnstile), Inngest (jobs), TopupHunt `apis.topuphunt.com` (UID check, no key), like-delivery API (URL stored in DB `settings`, owner-managed), SMS provider (URL in `sms_config`), TCP panel (URL in `tcp_config`), Google OAuth (via Lovable auth - see 6), Lovable managed email (see 6).

## 3. Public vs private

- PUBLIC (browser bundle): `VITE_*` only. Never put any other variable behind a `VITE_` prefix.
- PRIVATE: everything else. They are read only inside server handlers (`createServerFn`, `src/routes/api/**`).

## 4. How to get / regenerate each credential

Legend: RETRIEVABLE = you can see it at the original provider. REGENERATE = make a new one. NOT RETRIEVABLE = nobody can show the stored value.

| Variable | Status | Exact steps |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY`, DB password | NOT RETRIEVABLE from Lovable Cloud | Create your own Supabase project, Settings -> API Keys, copy URL / publishable / secret key. Data must be moved (section 7). |
| `SUPABASE_URL`, publishable key | Public values, same as in `.env` of the project | Already in `.env` (VITE_*). They point to Lovable Cloud; replace with your new project's. |
| `ADMIN_PANEL_PASSWORD` | RETRIEVABLE: you chose it | If you remember it, use it. Else REGENERATE. |
| `ADMIN_PANEL_PASSWORD_HASH` | REGENERATE from password | `node -e "const c=require('crypto');const s=c.randomBytes(16);console.log('scrypt$16384$8$1$'+s.toString('hex')+'$'+c.scryptSync(process.argv[1],s,64,{N:16384,r:8,p:1}).toString('hex'))" 'YourPassword'` |
| `ADMIN_SESSION_SECRET` | REGENERATE (any random) | `openssl rand -hex 32`. Only effect: admins must log in again. |
| `NAGORIKPAY_API_KEY`, `NAGORIKPAY_WEBHOOK_SECRET` | RETRIEVABLE at provider | NagorikPay merchant dashboard -> API / Webhook settings. Webhook URL: `https://YOURDOMAIN/api/public/nagorikpay`. |
| `FIREBASE_DATABASE_URL` | RETRIEVABLE | Firebase console -> Realtime Database -> URL at top. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | REGENERATE if file lost | Firebase console -> Project settings -> Service accounts -> Generate new private key. Paste the JSON as ONE line. (Old key keeps working until you delete it.) |
| `TG_LOG_BOT_TOKEN` | RETRIEVABLE | Telegram @BotFather -> /mybots -> bot -> API Token. After moving, re-register the webhook (below). |
| `TG_LOG_CHAT_ID` | RETRIEVABLE | Your numeric Telegram id (message @userinfobot). |
| `CLOUDFLARE_TURNSTILE_SECRET_KEY` | RETRIEVABLE | Cloudflare dashboard -> Turnstile -> your widget -> Settings. Add your new hostnames to the widget. |
| `INNGEST_SIGNING_KEY` | RETRIEVABLE | Inngest dashboard -> Manage -> Signing key. |
| `INNGEST_EVENT_KEY` | CREATE | Inngest dashboard -> Manage -> Event Keys -> Create. |
| `SMS_API_KEY` | RETRIEVABLE at provider | Your SMS provider dashboard. |
| `TCP_PANEL_ADMIN_ID` | RETRIEVABLE | From your TCP panel owner/admin. |
| `LOVABLE_CRON_SECRET` | NOT RETRIEVABLE (platform-managed) | REGENERATE any random string and make your scheduler send `Authorization: Bearer <it>`. |
| `LOVABLE_API_KEY` | NOT RETRIEVABLE, Lovable-only | Not needed after migration. |

Telegram webhook (after deploy): `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://YOURDOMAIN/api/public/tg-log&secret_token=<SHA256 of "tg-log:"+TOKEN>` - the secret is computed by `tgWebhookSecret()` in `routes/api/public/tg-log.ts`: `printf 'tg-log:%s' "$TOKEN" | sha256sum`.

## 5. Where each hosting setup needs them

- VPS (Node): put all server vars in `.env` or systemd `EnvironmentFile`; `VITE_*` must exist at BUILD time (they are baked into the browser bundle).
- Cloudflare Workers/Pages: `wrangler secret put NAME` for each private var (or dashboard -> Settings -> Variables). `VITE_*` as build variables.
- Vercel/Render/Netlify: dashboard Environment Variables; `VITE_*` marked available at build.
- Never commit `.env`. `.gitignore` currently does NOT ignore `.env` - add `.env` and `.env.*` (except `.env.example`) before pushing to any Git host.

## 6. Lovable-specific dependencies and how to remove them

1. Build preset: `vite.config.ts` uses `@lovable.dev/vite-tanstack-config`, which builds for Cloudflare Workers by default. VPS (Node) deploy needs the Nitro `node-server` preset; this was NOT tested here. Easiest zero-change path is to deploy the build to Cloudflare Workers (free) with the secrets above.
2. Inngest events: fixed in this audit. Set `INNGEST_EVENT_KEY` and events go straight to Inngest; without it the old Lovable gateway is used. Register the app URL `https://YOURDOMAIN/api/public/inngest` in Inngest ("Sync app").
3. Email (`/lovable/email/*`, `lib/email-templates/send-email.ts`): sends through Lovable's managed email API and will NOT work outside Lovable. Replace `sendLovableEmail` with Resend/Postmark/SES; the auth-email webhook must be replaced by Supabase Auth SMTP settings in your new project. Not changed here (needs your provider choice).
4. Google login: `integrations/lovable/index.ts` uses Lovable's OAuth broker. After moving, switch `src/routes/auth.tsx` to `supabase.auth.signInWithOAuth({provider:'google'})` and add your own Google OAuth client in Supabase. Not changed here (would break login before the move).
5. Cosmetic: CSP `frame-ancestors` and preview-host checks mention lovable domains (`start.ts`, `geo-guard.ts`, `verify-policy.ts`, `previewAuthStorage.ts`): harmless, leave as is.
6. `drizzle.config.ts` reads `LOVABLE_DB_MIGRATION_URL`: ignore; apply `drizzle/migrations/*.sql` (0000-0089, in order) with `psql` to your new database.

## 7. Migration steps (summary)

1. Backup: GitHub sync (Project settings -> Git) or Download codebase.
2. New Supabase project -> run `drizzle/migrations/*.sql` in numeric order via SQL editor or `psql`.
3. Move DATA: you do not have the DB password. Ask me to export your tables (profiles, deposits, orders, settings, ...) as SQL/CSV from here. Auth users and password hashes cannot be exported by the dashboard; users would need to reset passwords on the new site unless data is moved at DB level.
4. Create Firebase key (keep existing RTDB; same `FIREBASE_*` values keep Telegram balances intact - do NOT create a new database).
5. Fill `.env` from `.env.example`; build with `VITE_*` present; deploy.
6. Point NagorikPay webhook, Telegram webhook, Inngest sync, Turnstile hostnames, Cloudflare DNS to the new host.
7. Test: login, add money (small), UID check, admin login, one like order.

## 8. Credentials needing regeneration (summary)

NOT RETRIEVABLE: `SUPABASE_SERVICE_ROLE_KEY` (new project), `LOVABLE_CRON_SECRET`, `LOVABLE_API_KEY` (not needed).
REGENERATE (own choice): `ADMIN_SESSION_SECRET`, `ADMIN_PANEL_PASSWORD_HASH`, `INNGEST_EVENT_KEY`.
RETRIEVE from original provider: NagorikPay, Telegram, Firebase (new key if file lost), Turnstile, Inngest signing key, SMS, TCP panel.
