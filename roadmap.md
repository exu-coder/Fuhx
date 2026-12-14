# ARAF SHOP roadmap

## Old Cloud environment reference — Dec 2
- [x] Save old Cloud public connection configuration in .env.lovable.example without private secrets or active .env changes
- [ ] Clarify whether the owner wants the current connection changed or preserved; leave it untouched until answered

## Cloudflare Google login — Dec 1
- [x] External hosting uses the configured Google provider directly; editor keeps managed OAuth
- [x] Return to public /auth and wait for a session before /account
- [x] Three focused OAuth rules tests pass; preview build OK
- [ ] Real Google login after Cloudflare redeploy (owner tests); preview browser check blocked by existing site-down screen

## Admin unlimited + bot Glory order — Nov 30
- [x] Telegram owner bot: "FFGlory Order" button and /buyglory N (1-100), coupon sent in chat
- [x] Both admin accounts buy likes, memberships, API, Glory, TCP Bot and Custom SMS with no balance limit (tests pass)
- [ ] Live site and bot need Publish; real bot Glory order not sent (would use real stock)

## 7-day package + API day parameter — Nov 29
- [x] 8-day package becomes 7 days / 1,540 likes / ৳28 with the same package ID; running and past orders untouched
- [x] Website custom like minimum 1540 (7 days)
- [x] Like API `day=7..9999` builds an N-day auto-like order; below 7 rejected (400 invalid_days), nothing charged
- [x] 10 no-balance API calls in 1 minute → 5-minute lock + one Telegram alert
- [x] API docs updated (day parameter, invalid_days, no-balance lock)
- [ ] Live API and docs need Publish (package change in the database is already live)

## New database copy — Nov 28
- [x] Create all 52 tables in the new database and copy 516 accounts (same IDs) and 12,565 rows; counts and balances match live exactly
- [x] Nov 29 re-sync with sign-in details: 517 accounts, 154 password hashes, 519 Google/email links, 12,651 rows; hashes, links and balances match live exactly
- [ ] Night cutover: re-run the copy, then switch the site to the new database (waiting for the owner's go-ahead)

## Direct Pay minimum — Nov 28
- [x] Disable Direct Pay below ৳20 using the final payable price across shops; wallet unchanged
- [x] Reject below-minimum payment links before intent/provider creation; 21 tests pass, signed-in Likes low/high price and Instant→low→Wallet transitions verified, no purchase or page errors
- [ ] Revisit Cloudflare caching during the owner's nighttime database cutover discussion (waiting for owner)

## Owner request Nov 28 — 7 items
- [x] Admin dashboard: Live visitors now + Paid users count
- [x] Support & Chat: message any user by PIN / Gmail / name / Telegram ID / UID
- [x] User top banner when admin sent a message
- [x] Telegram bot: message/reply to any user
- [x] Add Money history: show Direct (Instant) Pay payments
- [x] Telegram notify when a payment link is generated
- [x] Admin Add Money: choose Main or Bonus balance (web + Telegram)
- [x] Verified: 4 DB tests (bonus never below 0, live 2-min window, paid-user count), typecheck, guest check-in row, signed-in banner + Direct Pay row (mocked data)
- [ ] Live site + Telegram bot buttons need Publish; admin panel screens and Telegram flows not clicked through (admin device gate)

## Owner Telegram backup — approved
- [x] Export every public application table in one database snapshot, plus Firebase root and Auth account metadata (password hashes unavailable)
- [x] Add owner-private bot buttons/commands delivering JSON, Python restore script and instructions; never export environment credentials
- [x] Verify 30 focused tests, service-only export, unsigned webhook 401, and real owner Telegram delivery: 51 tables, 11,682 rows, 11.78 MB JSON plus Python/instructions. Isolated PostgreSQL importer verifies money/bonus, 1,101 rows, generated columns, sequences, rollback, Auth prerequisite and no duplicate commission
- [ ] Activate new buttons/commands on the published bot webhook (requires Publish); Auth hashes/native schema/storage binaries remain outside this application-data export

## Owner-confirmed stuck deliveries — November 27
- [x] Settle orders #1726, #1858, #1866 and #2135 with 220 delivered each using existing settlement; retain the already-paid charges without a second debit
- [x] Verify completed orders, total charge ৳10.50 and unchanged main ৳657.07/bonus ৳100 balances; total spend increased from ৳386.43 to ৳396.93; #2625 remains refunded

## Referral wallet correction — approved
- [x] Route new commissions to main wallet/Firebase with durable retry and one credit per deposit
- [x] Move only the owner's approved ৳18.20 for PIN 134263: Firebase main read-back ৳18.71; profile main ৳0, bonus ৳0, earned ৳18.20; all three credits acknowledged
- [x] Verify 24 tests: SQL wallet routing, reseller exclusion, approval replay, legacy transfer, service access, Firebase lost-response/acknowledgement recovery; signed-in requester referral UI checked, no runtime errors
- [x] Read all referral paths: link/claim and stats follow rules; NagorikPay callback/webhook, web-admin/bot approvals now flush durable credits; wallet reads recover own credits; existing hourly reconciliation recovers failures without new cron; header/account/admin/chat/bot already read Firebase for linked users. Removed misleading order-commission copy. Customer-specific UI not signed into; actual customer Firebase read-back verified server-side
- [ ] Activate updated live server paths and reconciliation (requires Publish; code changes currently in preview)

## Fixed Bengali-English UI — approved
- [x] Keep existing profile rank names unchanged, as confirmed by the owner
- [x] Use the existing Bengali-English dictionary for all visitors, ignoring older language preferences; remove the account language switch
- [x] Keep FREEFIRE ITEM / OTHER ITEM in English, show the standard free-items section label in Bengali; remove Bengali letter spacing and shorten the account navigation label without redesigning
- [x] Verify dictionary parity and fixed-locale/reopen/storage-blocked rules (11 tests); signed-in account/home and guest 360px/1280px layouts, loaded Bengali font, normal account-label spacing and no browser errors

## Animated category title cards — approved
- [x] Optimize supplied animation and add a casual-save protective overlay (context menu and drag deterrence, not download prevention)
- [x] Share centered image/title headers across Likes, TCP, Glory and future categories; no badges
- [x] Verify signed-in mobile Likes/TCP/Glory, desktop, Day/Dark, reduced-motion still, loaded artwork and unchanged package selection; no runtime errors

## Workspace move
- [x] Connect Google Search Console
- [x] Connect Inngest
- [x] Email sender likef.example.com: Cloudflare NS records added, app sender updated (Lovable verification pending)

## Public API docs — approved
- [x] Separate anonymous public documentation from authenticated personal key state
- [x] Add /api/docs, preserve /api-docs redirect alias, change only balance-popover entry
- [x] Test public/private payload boundaries and all panel states; full suite 284/284 across 39 files; desktop/mobile public docs, builder, alias and keyless 401 verified; build OK
- [ ] Signed-in key-panel live UI read-back (blocked: self-session has no matching app account; eligible/ineligible states covered by tests)

## Like API six-item audit hardening — approved
- [x] Atomic single-active-key swap; real PostgreSQL concurrent swaps, partial uniqueness and rollback tested
- [x] Atomic Firebase balance/receipt write; lost-response, replay, refund, insufficient balance and eight retries tested
- [x] Atomic 60/minute admission; 61 concurrent PostgreSQL calls admit 60 and reject one
- [x] Ineligible owner revoke; creation still requires verified eligibility
- [x] Telegram verification outage returns locked site-only progress; creation/API fail closed
- [x] UID-global 30-minute processing guard returns 409 before money calls; stale/read-error regressions pass (check is not an atomic UID reservation)
- [x] Full suite: 278 tests across 38 files passed; preview build OK; missing-key endpoint 401; live paid delivery/authenticated UI not exercised

## Custom SMS — approved, blocked
- [x] Initial validation, exact 1.30 BDT conversion and structured-response parser: 26 tests passed
- [ ] Complete SMS schema, payments, buyer/admin UI, fallback parser and dispatch (blocked: single-table migration timeout 08006; SMS_API_KEY absent; reseller eligibility unavailable)
- [x] Apply owner's updated default price of 1.30 BDT per SMS to the plan and future build; retain admin-editable settings
- [x] Record owner SMS validation, price snapshot, refund/uncertainty, logging and admin requirements
- [x] Owner approved updated SMS plan
- [ ] Configure FSCOIN award, consent/limits and retention (awaiting owner values before launch)

## Approved reseller tiers and PIN-based admin
- [x] Update the plan for reseller discount display: struck-through normal reference above prominent payable reseller price; normal users never receive reseller rates
- [x] Record owner requirements and prepare the combined pricing, balance, owner-panel and badge plan
- [ ] Confirm missing twelfth admin section and unspecified offer/mission/group-like/force-join rules (awaiting owner definitions)
- [ ] Build shared tiers/PIN assignment, audience pricing and TCP eligibility (blocked: October 20 retry failed three times, including a single-table migration retried unchanged; no schema applied)
- [ ] Build audited PIN balance Add/Subtract/Set for Firebase and ordinary wallets (blocked: database connectivity)
- [ ] Enforce reseller referral exclusion, golden badges and owner panel organization (blocked: authoritative tier schema unavailable)
- [ ] Verify concrete business-rule tests and available end-to-end flows (blocked: implementation awaits database recovery; incomplete source files removed to preserve shop)

## Approved TCP bot orders
- [x] Revise the plan for exact 20-second SUCCESS, Support PIN/per-user tokens, both reset protocols and editable admin TCP controls; current database confirms Support PIN is non-null and unique (discussion only, no application changes)
- [x] Build approved TCP database/payment/dispatch with Support PIN tokens and confirmed timer/failure rules
- [x] Build category purchase, buyer notification/My Orders controls and owner TCP settings/server controls
- [x] Verify TCP prices/allowances/cooldowns/ownership/idempotency, controlled panel dispatch and Firebase lost-response recovery; public desktop/mobile entry verified
- [ ] Signed-in TCP purchase/control and owner-admin read-back (requires the user to identify an account or sign in; self-session has no matching app account)
- [ ] Activate TCP dispatch and verify real panel (requires owner to save panel URL, TCP_PANEL_ADMIN_ID, publish + Inngest sync; no real payment/panel call made)

## Approved serialized like queue
- [x] Add service-only durable queue, stable pair positions and transactional reset/claim/settlement
- [x] Route orders, automatic batches, force sends and API tests through one Inngest dispatcher
- [x] Add 04:00 reset and 04:30 enqueue workflows without deliberate call gaps
- [x] Verify PostgreSQL queue rules and actual wallet/Telegram settlement, signed discovery, unsigned rejection, unchanged homepage and preview build
- [ ] Verify a hosted delivery end-to-end with controlled provider responses (requires published Inngest sync; no live customer payment or like API sent during implementation)
- [ ] Verify published Inngest normal/60s requests and activate scheduled workflows (requires publishing and Inngest sync)

## Descriptive shopping headings
- [x] Use catalog-confirmed Free Fire likes in the single homepage H1 and category H1; other categories use actual package names, with no invented top-up claims
- [x] Verify English/Bengali headings, current category page and 360px preview without overflow; seven existing tests pass and preview build OK

## Search title and brand logo refresh
- [x] Align homepage search/social title and Bengali snippet with approved offer; exclude generic promotional copy from snippets without visual changes
- [x] Refresh existing-logo favicon to 192×192 and Organization logo reference; preview/live favicon responds 200 and robots allows crawlers
- [x] Align actual likes category metadata and self-canonical; verify active sitemap and direct 220-like package-selection entry
- [x] Verify rendered metadata, unchanged homepage, 360px shopping entry, UID payment gate and automatic build; zero browser errors. Live search requires Publish and Google recrawl; ranking/index display is not guaranteed

## Performance-first category upgrade
- [x] Profile default, switching and scroll with 390px/4× CPU: continuous WebGL causes sustained long tasks; six packages do not warrant virtualization
- [x] Bound adaptive decorative rendering, isolate card updates, share visibility observation and eliminate repeated touch bounds reads
- [x] Compare the same workload before visual polish; logo reduced from 1.7 MB to 122 KB without layout changes
- [x] Verify signed-in real UID/payment gating, orders/account, themes, reduced motion, touch cancellation, 320–1280px and prolonged navigation; 48 tests, focused lint and automatic build pass
- [x] Record measured results and limits in the performance report; no physical-device, paid transaction, admin CRUD or production-vitals claims
- [ ] Physical-phone smoothness and production Core Web Vitals verification (requires a physical device and deployed field/lab measurements)
- [ ] Browser-wide blocked auth-storage fallback (generated auth storage emits errors when every storage key is blocked; outside presentation scope and generated files cannot be edited)

## Homepage brand search information
- [x] Set the requested exact homepage search/social title and brand-focused Bengali descriptions; add self-referencing canonical and brand structured data without visible design changes
- [x] Verify rendered exact search/social titles, Bengali description, one self-canonical and brand structured data; preview build OK. Live changes require Publish; Google indexing/rankings are not guaranteed and Search Console access is not connected.

## Premium category pages and touch feedback
- [x] Keep homepage/login intact and verify first-visit Day mode and remembered theme, including blocked browser storage
- [x] Redesign category headers and product cards using actual catalog information and category artwork, keeping checkout behavior unchanged
- [x] Add scoped category atmosphere and immediate, reduced-motion-safe touch feedback
- [x] Verify category selection, real UID unlock/invalidation, 320–1280px sizing, native touch press/swipe/tap, themes, empty categories and 30 existing/new tests

## Preserve-design animation enhancement
- [x] Enrich existing floating scene with layered geometric motion and bounded scroll depth; retain all colors and layout
- [x] Smooth touch input, card settling and existing hero/category micro-motion without idle DOM loops
- [x] Verify original appearance, down/up/top navigation, real UID/payment unlock, 320–414px and desktop sizing, moving WebGL, lite/reduced-motion and no-WebGL fallback; 28 tests pass

## Done (phase 1)
- [x] Logo (4.3 removed), blood-red 3D theme, Kelly loader, click sound toggle
- [x] Player UID check, likes packages, custom likes (220 step, min 1600), memberships listed
- [x] Wallet (payment-first + auto refund), deposit requests, admin panel (API pool, deposits, prices)
- [x] Rank journey, recent orders feed (masked)

## Next
- [x] Premium tactile 3D categories and magnetic buttons, opt-in phone motion with reduced-motion fallback (touch/pointer verified; physical phone sensor requires device testing)
- [x] Neon blue/cyan/electric-blue theme, floating blue crystals, cyber grid, energy dust and holographic card details
- [x] Server-side TopupHunt verification: real UID 11541929589 shows nickname and unlocks payment in browser
- [x] NagorikPay checkout wiring, verified idempotent settlement, signed webhook, callback page and admin connection test; merchant key stored securely
- [ ] Confirm actual paid NagorikPay deposit/instant order end-to-end (blocked: no registered account or user-authorized real transaction; provider reachability confirmed only)
- [x] Multi-category storefront, category product/UID/payment pages and admin category/banner/product CRUD
- [x] Obsidian cyber luxury theme, category artwork and metallic 3D profile with live stats and rank journey
- [x] My Codes/Logs navigation; desktop/mobile category selection and payment gating verified
- [ ] Signed-in profile and admin CRUD verification (blocked: no registered account; owner must register first to retain first-admin ownership)
- [ ] Daily auto-like delivery at 04:20 BD for memberships, My Membership logs
- [ ] Spin wheel + FS coins (waiting on user's odds decision; no unwinnable prizes)
- [ ] Live chat, announcement banner, share card, video tutorials
- [ ] Request signing / anti-tamper extras

## Immersive experience upgrade
- [x] Coordinated scroll/motion lifecycle and adaptive effects with graceful fallback
- [x] Full-depth brand stage, floating 3D scene and layered category/product cards
- [x] Hysteresis-based category navigation and mobile safe areas
- [x] Loading failsafe, responsive/reduced-motion and shopping-flow checks
- [x] Apply owner's updated white/light-pink base with premium complementary colors
- [x] Provide remembered Day/Dark switch: white-blush Day and previous dark cyber appearance

- [ ] Physical device orientation feel check (blocked: requires a real phone sensor; permission handling and touch fallback verified in browser)

## Admin panel hardening
- [x] Admin password verified against a salted scrypt hash secret (plain-secret fallback kept); hash stored as ADMIN_PANEL_PASSWORD_HASH, never in code
- [x] Rate-limit bypass closed: client IP sanitized to a valid literal and attempt counting fails closed on query errors
- [x] 3-device approval cap enforced atomically by a locked service-role-only database function; decline/remove flow unchanged
- [x] 68 tests pass (6 new admin-security tests); preview build OK. End-to-end device approval on a live admin session still requires the owner's account

- [x] ARAFAT Like API docs page + public endpoint

## Like API follow-up — approved
- [x] Refine docs gold-coin styling and motion without changing unrelated pages; Low/reduced motion remain static
- [x] Make confirmed Revoke → Generate new key visible with permanent revoked status
- [x] Sum canonical Telegram deposit ledger plus approved site top-ups (site credit paths do not write bot transactions)
- [x] Persist API server_name on orders and forward through every queue attempt; website defaults BD without a server selector
- [x] Regression tests and signed-out desktop/mobile access checks; preview build OK
- [ ] Authenticated docs/key visual flow and live regional delivery verification (blocked: no requesting-user auth account; no authorized provider order sent)

## Friday recharge offer (Nov 20, 48h)
- [x] Public coupon FRIDAY300: ৳300+ recharge gives ৳100 bonus balance, repeatable, expires after 48h
- [x] Coupon bonus honors balance target (bonus balance = likes only)
- [x] 48h entry popup with Add Money button; Glory Credit popup queued to return

## Reseller Glory wallet permission — approved Nov 27
- [x] Per-reseller switch in reseller panel (default off); on = that reseller may buy Glory from wallet, enforced server-side (rules test 8/8; 10 resellers all start off)
