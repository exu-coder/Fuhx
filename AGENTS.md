<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Category pages share `CategoryHeroHeader` so new catalog categories inherit the animated title treatment; the save-deterrent layer is not a security boundary.
- Shop rules use `rules.ts`; SMS validation/money/parsing use `sms-rules.ts`, each with tests, to isolate rules from financial effects.
- Motion is decorative: demand-driven lazy/error-bounded WebGL, reduced-motion aware; Low graphics omits heavy effects. Visual controls never change orders/prices/layout.
- Turnstile runs invisibly via `turnstile.functions.ts`; any server re-check must never depend on a client flag.
- SEO: H1s/metadata use active catalog names, never invented offers; promo copy is data-nosnippet; favicon uses the brand logo.
- Prices and wallet balance changes happen only server-side: `place_order`/`finish_order` SQL functions (service role only) via `src/lib/shop.functions.ts`, so clients can never set prices or skip payment. Checkout quotes share `orders.server.ts` across wallet and instant payments.
- Signed-in pages live under `src/routes/_authenticated/`; the first registered user becomes admin via the signup trigger.
- Catalog categories/banners/packages are admin-managed DB records; category fulfillment picks auto likes vs manual. Delivered codes live in owner-scoped deliveries, never public fields.
- NagorikPay settlement requires independent provider verification bound to the stored intent, owner, amount and transaction; a service-only row-locked RPC settles once before fulfillment. Webhooks use the exact raw body with timestamped HMAC; redirect parameters never authorize payment.
- Like orders settle on API-reported delivered count (partial refund); above-instant-limit orders and memberships become auto-like packages, so billing never exceeds delivery. Maintenance is enforced in the server quote.
- UI text goes through `src/i18n` (`useT`, en/bn dictionaries with key-parity test); database content is never translated, so owner-entered names stay exact.
- Fixed UI locale prevents saved-language overrides.
- Chat uses `chat.functions.ts` (service writes, participant reads); connections need acceptance via Chat ID; daily per-chat caps and cron purge.
- Profile photos are stored as validated 256px data URLs via `set_my_avatar` because public storage buckets are blocked in this workspace.
- Site "down" mode is a root-loader check of the `site_down` setting (missing = down) rendering a fake browser DNS error; the secret admin route is always exempt so the owner can switch it back.
- Referral trigger creates commission once per deposit; Firebase outbox credits use `ref-dep-{deposit_id}` then acknowledge. Wallet/deposit paths and existing hourly reconciliation retry safely; `claim_referral` binds once, preventing client credits.
- Security headers are added in `src/start.ts` request middleware; framing is limited via CSP frame-ancestors so the editor preview keeps working.
- Suspicious actions (parallel double-spend, banned-user attempts) are logged server-side to `security_alerts` (service-role only) via `alerts.server.ts`; `place_order` row-locks the profile before the balance check.
- Telegram login verifies Firebase RTDB; linked users use only Firebase balance. Wallet balance and order_charges receipt commit in one root ETag PUT to survive crash/replay; insufficient general adjustments write nothing. Firebase secrets stay inside handlers.
- All provider calls use `like_delivery_queue` + Inngest; singleton DB ownership spans both attempts, preventing overlap across instances. Interrupted calls block dispatch rather than replaying ambiguous deliveries.
- Stable API positions define pairs; service-only RPCs rotate, count quota and settle. Admin URLs stay masked; browser grants remain revoked.
- Inngest is built inside the signed handler; daily jobs only reset/enqueue, each dispatcher step performs one provider request, with no intentional gap or automatic provider replay.
- Queue settlement persists Telegram refunds before idempotent Firebase credits, so a credit retry never repeats delivery.
- TCP rules use tcp-rules.ts and service-only transactional RPCs; PIN counters and request keys prevent token/payment duplicates. Separate Inngest operations never replay calling commands. Telegram balance plus immutable charge outcome use one root ETag write; owner gate protects config/resellers.
- Bans lock the account plus every random per-browser device id (`user_devices`/`banned_devices`, service-only) via `ban.server.ts`; chat abuse uses token-based `profanity.ts` with tests, never phone-model fingerprints, so same-model strangers are never locked.
- Like API: serialized key swaps, 60/min admission, one active key, verified eligibility (not revoke), outage locks panel, 30min UID guard.
- Public docs loaders never fetch keys/wallets (SSR/cache leak risk); personal state is authenticated.
- Paid flows offer wallet and instant pay; TCP instant orders are server-priced and created once in `settle_gateway_payment`.
- Free tools require a single-use, user-bound server nonce (tool_nonces, 5 min) issued at click time, so copied requests cannot be replayed.
- Spam alerts use `spam.server.ts` (tool_hits counters, notify once per burst, block above the limit); service pauses live in `settings.service_pause` (SMS reuses sms_config.maintenance) and are enforced in the server quote/checkout.
- Burst limits use `rate-limit.server.ts` (tool_hits counters + lock rows, per IP for public endpoints, per account otherwise) and spamWatch now blocks above its limit, so bots cannot hang the server or providers.
- Refunds and admin/bot balance changes go through `money.server.ts`, which credits Telegram-linked users in Firebase (idempotent keys) and others in the wallet; SQL refund RPCs skip the wallet for Telegram users, so the two balances never drift.
- Public API admission (`admit_api_request`) enforces 60/min plus a 60-in-30s → 60s key lock atomically in SQL, so parallel bursts cannot race a client-side counter.
- Refund funnel (preview/confirm/success/failure) is logged to service-only `refund_events` via `logRefund` in `money.server.ts`; success/failure also notify Telegram, so every refund path is measured in one place.
- `settings.tg_bot_enabled` (missing = on) gates both the owner bot webhook and `tgLog` notifications; it is toggled from the website because a disabled bot cannot switch itself back on.
- Owner identity (email/Telegram IDs) lives only in `admin.server.ts`; browsers ask `amIOwner`, and every money-changing admin action requires `requireAdminGate` (role + approved device), so stolen tokens alone cannot approve deposits/orders.
- Baki (credit) accounts live in service-only `credit_accounts`/`credit_ledger`; only enabled accounts may go negative (checked in `place_order`, `credit.server.ts` for Firebase debits), so nobody else can overdraw.
- Bonus balance (`profiles.bonus_balance`, coupons with `balance_target`) is spent only on like orders, after main balance (bonus covers the shortfall); `orders.bonus_paid` makes SQL refunds return the bonus part to bonus balance, so bonus can never become withdrawable main money.
- FFGlory credits: `glory-rules.ts` + service-only `glory_wallet_charge`/`glory_settle` RPCs charge main balance (never bonus) before the provider coupon call and settle once with partial refunds, so failed or short deliveries always refund.
- App-shell service worker: vite-plugin-pwa generateSW (NetworkFirst pages, CacheFirst hashed assets), registered only via `src/lib/pwa-register.ts` on the published domain, so previews never get stale caches; `?sw=off` unregisters.
- Offline state comes from `src/lib/network.ts` (two failed `/api/public/ping` probes, never navigator.onLine alone) and every order/payment handler awaits `requireOnline()` first, so healthy users never see false offline and offline taps never queue a purchase.
- No clock-based request proof (`requestProof` is a pass-through): phone clock skew blocked customers; rely on server checks, rate limits, row locks.
- `docs/ai-context/memory` mirrors project memory; update it with every memory change, since memory is not in code backups.
