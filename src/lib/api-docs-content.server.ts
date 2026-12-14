export const AI_NOTE = `AI NOTE — COMPLETE BUILD SPEC FOR THE ARAFAT LIKE API
(Written so that ANY AI model, even a small one, can build a working bot from this text alone. Read every line. Do not invent extra endpoints, parameters or fields.)

========================================
PART 0. WHAT THIS API DOES (plain words)
========================================
- ARAFAT SHOP sells Free Fire profile likes. The API lets the key owner order likes for any Free Fire UID from their own bot (Telegram, Discord, Go, Python, Node, PHP, anything that can send an HTTP GET).
- Money is taken from the key owner's ARAFAT wallet. There is no card / payment step inside the API.
- There are exactly FOUR endpoints. All return JSON. Nothing else exists.
    1) ORDER LIKES   : GET https://fflikesbd.shop/api/public/v1/like
    2) MY MEMBERSHIP : GET https://fflikesbd.shop/api/public/v1/membership
    3) CUSTOM SMS    : GET or POST https://fflikesbd.shop/api/public/v1/sms
    4) REFUND (UID)  : GET or POST https://fflikesbd.shop/api/public/v1/refund
- RATE LIMIT (all endpoints, per key): more than 60 requests inside any 30 seconds => key is locked for 60 seconds (HTTP 429, error "rate_limited", retry_after 60). Also max 60 requests per minute.
- Region is always BD. Never send a region/server parameter.

========================================
PART 1. THE API KEY
========================================
- Looks like: fx_live_ followed by letters/numbers.
- It is a password. Store it in an environment variable named ARAFAT_API_KEY. Never hard-code it, never print it, never send it to end users, never put it in front-end/browser code.
- Wrong or revoked key => HTTP 401, error "invalid_key". Stop and ask the owner for a new key.

========================================
PART 2. ENDPOINT 1 — ORDER LIKES
========================================
URL: GET https://fflikesbd.shop/api/public/v1/like?uid=<UID>&key=<KEY>[&package=<PACKAGE_ID>][&day=<DAYS>]
Query parameters (exactly these, no others):
  uid      required  digits only, 5 to 16 characters (Free Fire player UID)
  key      required  the API key
  package  optional  a package id copied from the "Packages" list on the docs page. If missing, the cheapest INSTANT package (220 likes) is used.
  day      optional  whole number of days, 7 to 9999. Buys an AUTO-LIKE order of 220 likes per day for that many days
                     (day=30 => 30 days, 6600 likes). Price = days x the 220-like rate (reseller rate for resellers).
                     When day is sent, package is ignored. Below 7, above 9999 or not a number => HTTP 400 "invalid_days", nothing charged.
                     Message: "Minimum 7 days, maximum 9999 days."

There are TWO kinds of packages:
  A) INSTANT package (220 likes). Likes are sent right now, the answer contains the real delivered count.
  B) AUTO-LIKE package (for example 1600, 3000, 6000 likes, or a membership of N days).
     One single API call buys the whole package. The first 220 likes are sent immediately,
     then the ARAFAT server automatically sends 220 likes every day at 04:30 AM Asia/Dhaka until the total is finished.
     The bot must NOT call the order endpoint again every day. Use ENDPOINT 2 to watch progress.

Response "status" field — ALWAYS branch on this number:
  status 1 (HTTP 200) = INSTANT likes delivered.
      Fields: UID, PlayerNickname, LikesBeforeCommand, LikesAfterCommand, LikesGivenByAPI (likes added), Charged (taka taken), Balance (wallet left), OrderNo.
  status 2 (HTTP 200) = this UID already got an instant hit today (since 04:00 AM Dhaka) or the provider gave 0. Charged 0. Do not retry before 04:00 AM Asia/Dhaka. Tell user: "Already sent today, try after 4 AM".
  status 3 (HTTP 202) = delivery still running. Do not resend. Check My Orders on the website later.
  status 4 (HTTP 200) = AUTO-LIKE package activated. Fields: UID, PlayerNickname, Package, OrderNo, Charged, Balance, message, Membership (object, same shape as one item from ENDPOINT 2).
  status 0 = error, nothing charged (or already refunded). Read "error" and "message".

Error codes (status 0):
  400 invalid_request      bad uid/package format
  400 invalid_package      package id not available
  400 invalid_days         day is below 7, above 9999 or not a whole number -> fix the day value
  400 order_unavailable    maintenance or UID not found
  401 invalid_key          wrong/revoked key -> stop
  402 insufficient_balance has balance, required, short -> tell user to Add Money. Do NOT keep retrying:
                           10 no-balance calls within 1 minute lock the account for 5 minutes (HTTP 429)
  403 account_unavailable  account blocked or not eligible -> stop
  409 order_in_progress    same UID already running -> wait, do not resend
  429 rate_limited         order endpoint: 10 no-balance calls in 1 minute => locked 5 minutes (retry_after up to 300).
                           other endpoints: more than 60 requests in 30 s (or 60/min) -> wait retry_after seconds (60)
  500/503 server_error     temporary, wait 30 seconds and try once more
  502 delivery_failed      refunded automatically

========================================
PART 3. ENDPOINT 2 — MY MEMBERSHIP (read only, free)
========================================
URL: GET https://fflikesbd.shop/api/public/v1/membership?key=<KEY>[&uid=<UID>][&all=1]
  key  required
  uid  optional  only show packages of this UID
  all  optional  "1" = also include finished packages (default shows only active)
Never charges money. Counts toward the 60 requests/minute limit.

Response:
{
  "status": 1,
  "Count": 2,               // packages in this answer
  "ActiveCount": 2,
  "TotalLikes": 3200,       // sum of all packages
  "DeliveredLikes": 600,
  "RemainingLikes": 2600,
  "Memberships": [
    {
      "OrderNo": 10452,
      "UID": "123456789",
      "PlayerNickname": "ARAFAT•King",   // saved once when ordered, not fetched daily
      "Package": "1600 Likes",
      "TotalLikes": 1600,
      "DeliveredLikes": 400,
      "RemainingLikes": 1200,
      "LikesPerDay": 220,
      "ProgressPercent": 25,
      "EstimatedDaysLeft": 6,
      "Status": "active",              // active | completed | cancelled
      "LastBatchLikes": 220,
      "LastBatchStatus": "...",
      "LastBatchDate": "2026-10-23",
      "LastSentAt": "2026-10-23T22:30:05Z",
      "NextBatch": "Daily 04:30 AM Asia/Dhaka",
      "CreatedAt": "2026-10-22T08:10:00Z"
    }
  ]
}

========================================
PART 4. GOLDEN RULES (must follow)
========================================
1. ONE REQUEST AT A TIME. Never send parallel or simultaneous requests. Send, wait for the answer, then wait at least 3 SECONDS before the next.
2. HTTP timeout 30 seconds. Never resend while a request is still open.
3. Each UID gets ONE instant hit per day. Day resets at 04:00 AM Asia/Dhaka (UTC+6).
4. A maximum 60 requests per minute per key. Rate limit: 60+ requests within 30 seconds locks the key for 1 minute (429 rate_limited, retry_after 60).
5. Charged only for delivered likes; failures refund automatically. Every API order also appears in My Orders on the website with an API tag.
6. Never show the API key to users. Never log full URLs that contain the key.

========================================
PART 5. SUGGESTED BOT COMMANDS (example design)
========================================
/like <uid>              -> ENDPOINT 1 without package (220 instant)
/buy <uid> <package_id>  -> ENDPOINT 1 with package (auto-like if it is a big package)
/my                      -> ENDPOINT 2, print every membership: "UID (Nickname): Delivered/Total, Remaining, ~Days left"
/my <uid>                -> ENDPOINT 2 with uid
Message templates:
  status 1: "Sent {LikesGivenByAPI} likes to {PlayerNickname} ({UID}). Charged ৳{Charged}. Balance ৳{Balance}."
  status 2: "{UID} already got likes today. Try after 4:00 AM BD."
  status 4: "Auto-like started for {PlayerNickname} ({UID}): {Membership.TotalLikes} likes, 220/day. First 220 sent now."
  402:      "Not enough balance. Need ৳{short} more."

========================================
PART 6. MINIMAL CODE (JavaScript / Node 18+)
========================================
const BASE = "https://fflikesbd.shop/api/public/v1";
const KEY = process.env.ARAFAT_API_KEY;
async function call(path, params) {
  const q = new URLSearchParams({ ...params, key: KEY });
  const r = await fetch(BASE + path + "?" + q, { signal: AbortSignal.timeout(30000) });
  return { http: r.status, j: await r.json() };
}
const { j } = await call("/like", { uid: "123456789" });
if (j.status === 1) console.log("Sent", j.LikesGivenByAPI, "to", j.PlayerNickname);
else if (j.status === 2) console.log("Already sent today");
else if (j.status === 4) console.log("Auto-like active", j.Membership);
else console.log("Error", j.error, j.message);
await new Promise(s => setTimeout(s, 3000));
const m = await call("/membership", {});
for (const x of m.j.Memberships ?? []) console.log(x.UID, x.PlayerNickname, x.DeliveredLikes + "/" + x.TotalLikes, "left", x.RemainingLikes);

========================================
PART 7. ENDPOINT 3 — CUSTOM SMS (Bangladesh numbers only)
========================================
URL: GET or POST https://fflikesbd.shop/api/public/v1/sms
Parameters (query string, JSON body or form body):
  key         required  the API key
  number      required  Bangladesh mobile: 01XXXXXXXXX (11 digits). +8801... and 8801... are accepted and converted.
  msg         required  message text, 1 to 1000 characters (Bangla allowed)
  request_id  optional  your own UUID. Re-sending the SAME request_id never charges twice (safe retry).
Price: taken from the wallet per SMS (৳1.00; approved resellers pay a lower rate set by the admin, shown on their SMS page). Price is decided by the server, never send a price.
Responses:
  status 1 (HTTP 200) = sent. Fields: result "sent", Number, Charged, Balance, SmsId.
  status 3 (HTTP 202) = gateway did not confirm. Do NOT resend. Check SMS history on the website.
  status 0 = error. 400 invalid_number / invalid_message, 401 invalid_key, 402 insufficient_balance,
             403 account_unavailable, 429 rate_limited (wait 60 s), 502 sms_failed (refunded), 503 maintenance.
Example: curl "https://fflikesbd.shop/api/public/v1/sms?key=$ARAFAT_API_KEY&number=017XXXXXXXX&msg=Hello"

========================================
PART 8. ENDPOINT 4 — REFUND BY UID
========================================
URL: GET or POST https://fflikesbd.shop/api/public/v1/refund?key=<KEY>&uid=<UID>[&preview=1]
Parameters (query string, JSON body or form body):
  key      required  the API key
  uid      required  Free Fire UID, digits only, 5 to 16
  preview  optional  "1" = only SHOW what would be refunded. Nothing changes. Use this first and ask the user to confirm.
What it does (without preview):
  - Finds the key owner's OWN active/paused AUTO-LIKE packages for that UID (never other people's).
  - Cancels the likes not delivered yet and adds the money back to the key owner's balance IMMEDIATELY.
    (Telegram-login accounts get it on their Telegram balance; normal accounts on the website wallet.)
  - Amount per package = price YOU actually paid x likes_left / likes_total, rounded to 2 decimals.
    Resellers get back their reseller price, normal users their normal price. Nobody gets more or less than paid.
  - Already delivered likes are never refunded. Instant 220-like orders are settled at delivery and are not refundable here.
  - It is final: the package stops; likes will not continue.
Responses:
  status 1 (HTTP 200) preview=1 : preview true, uid, likes_left, refundable_amount, packages[{order_id, package, likes_total, likes_delivered, likes_left, paid, refund}]
  status 1 (HTTP 200) refund    : message "Refund processed", uid, likes_cancelled, refunded_amount, new_balance, refunds[{order_id, likes_cancelled, refunded, credited}]
                                  optional failed[] lists packages that could not be refunded right now.
  status 0 errors: 400 invalid_request, 401 invalid_key, 403 account_unavailable,
                   404 nothing_to_refund (no active package with likes left for this UID),
                   409 refund_failed (likes are being delivered this minute; wait 60 s and try once),
                   429 rate_limited, 503 maintenance/server_error.
Calling it twice is safe: the second call answers 404 nothing_to_refund (never pays twice).
Example:
  curl "https://fflikesbd.shop/api/public/v1/refund?key=$ARAFAT_API_KEY&uid=123456789&preview=1"
  curl "https://fflikesbd.shop/api/public/v1/refund?key=$ARAFAT_API_KEY&uid=123456789"`;

// Docs content is public; it never contains a real key or personal data.

export function docsContent(baseUrl: string, sampleKey: string, membershipUrl = baseUrl.replace(/\/like$/, "/membership")) {
  const url = `${baseUrl}?uid=123456789&key=${sampleKey}`;
  const mUrl = `${membershipUrl}?key=${sampleKey}`;
  const smsUrl = baseUrl.replace(/\/like$/, "/sms");
  const refundUrl = baseUrl.replace(/\/like$/, "/refund");
  return {
    membershipUrl,
    rateLimit: [
      "Every endpoint (like, membership, sms, refund) shares one limit per API key.",
      "More than 60 requests within any 30 seconds locks the key for 1 minute (HTTP 429, error rate_limited, retry_after in seconds).",
      "Also never more than 60 requests per minute. Send one request at a time and wait ~3 seconds between calls.",
    ],
    refund: {
      url: refundUrl,
      steps: [
        "Call with key + uid + preview=1 to see likes left and the exact taka you will get back.",
        "Call again without preview to refund. Money is added to your balance instantly.",
        "Only your own active auto-like packages for that UID are refunded; delivered likes never are.",
        "Refund = price you paid × likes left ÷ total likes (reseller price for resellers, normal price for others).",
      ],
      params: [
        { name: "key", required: true, type: "string", desc: "Your API key (fx_live_…)" },
        { name: "uid", required: true, type: "string", desc: "Free Fire UID (5–16 digits)" },
        { name: "preview", required: false, type: "0 | 1", desc: "1 = only show the refund amount, change nothing" },
      ],
      responses: {
        preview: { status: 1, preview: true, uid: "123456789", likes_left: 1200, refundable_amount: 24, packages: [{ order_id: 10460, package: "1600 Likes", likes_total: 1600, likes_delivered: 400, likes_left: 1200, paid: 32, refund: 24 }] },
        done: { status: 1, message: "Refund processed", uid: "123456789", likes_cancelled: 1200, refunded_amount: 24, new_balance: 124, refunds: [{ order_id: 10460, likes_cancelled: 1200, refunded: 24, credited: true }] },
        error: { status: 0, error: "nothing_to_refund", message: "No active auto-like package with likes left for this UID", uid: "123456789" },
      },
      errors: [
        { http: 200, code: "status 1", desc: "Preview shown, or refund done and balance credited" },
        { http: 400, code: "invalid_request", desc: "Bad uid format" },
        { http: 401, code: "invalid_key", desc: "Missing, unknown or revoked key" },
        { http: 403, code: "account_unavailable", desc: "Account blocked" },
        { http: 404, code: "nothing_to_refund", desc: "No active package with likes left for this UID (also on a repeat call)" },
        { http: 409, code: "refund_failed", desc: "Likes are being delivered right now; wait 60 s, try once" },
        { http: 429, code: "rate_limited", desc: "60+ requests in 30 s; locked 60 s" },
      ],
      code: {
        curl: `# 1. Preview (changes nothing)\ncurl --max-time 30 "${refundUrl}?key=${sampleKey}&uid=123456789&preview=1"\n\n# 2. Refund now\ncurl --max-time 30 "${refundUrl}?key=${sampleKey}&uid=123456789"`,
        python: `import os, requests\n\nURL = "${refundUrl}"\nKEY = os.environ["ARAFAT_API_KEY"]\n\np = requests.get(URL, params={"key": KEY, "uid": "123456789", "preview": "1"}, timeout=30).json()\nif p["status"] == 1:\n    print("Will refund", p["refundable_amount"], "for", p["likes_left"], "likes")\n    r = requests.get(URL, params={"key": KEY, "uid": "123456789"}, timeout=30).json()\n    print(r.get("message"), r.get("refunded_amount"), "new balance", r.get("new_balance"))\nelse:\n    print("Error", p["error"], p["message"])`,
        javascript: `const URL_ = "${refundUrl}";\nconst KEY = process.env.ARAFAT_API_KEY;\nconst get = async (p) => (await fetch(URL_ + "?" + new URLSearchParams({ key: KEY, ...p }), { signal: AbortSignal.timeout(30_000) })).json();\nconst pv = await get({ uid: "123456789", preview: "1" });\nif (pv.status === 1) {\n  const r = await get({ uid: "123456789" });\n  console.log(r.message, r.refunded_amount, r.new_balance);\n} else console.log(pv.error, pv.message);`,
        php: `<?php\n$q = http_build_query(["key" => getenv("ARAFAT_API_KEY"), "uid" => "123456789"]);\n$res = json_decode(file_get_contents("${refundUrl}?" . $q), true);\nprint_r($res);`,
      },
    },
    sms: {
      url: smsUrl,
      steps: [
        "Create your API key above (same key as the Like API).",
        "Call the URL with number and msg. GET or POST both work.",
        "Read the status field: 1 = sent, 3 = not confirmed (do not resend), 0 = error.",
        "Optional: send request_id (a UUID) so a retry never charges twice.",
      ],
      params: [
        { name: "key", required: true, type: "string", desc: "Your API key (fx_live_…)" },
        { name: "number", required: true, type: "string", desc: "Bangladesh mobile, 01XXXXXXXXX (+880 accepted)" },
        { name: "msg", required: true, type: "string", desc: "Message text, 1–1000 characters, Bangla OK" },
        { name: "request_id", required: false, type: "uuid", desc: "Your own UUID for safe retries (no double charge)" },
      ],
      pricing: [{ who: "Normal user", price: "৳1.00 / SMS" }, { who: "Reseller", price: "Lower rate set by admin (shown on your SMS page)" }],
      responses: {
        sent: { status: 1, result: "sent", Number: "017XXXXXXXX", Charged: 1, Balance: 49, SmsId: "uuid" },
        uncertain: { status: 3, result: "uncertain", message: "Gateway did not confirm. Do not resend.", Charged: 1 },
        error: { status: 0, error: "insufficient_balance", message: "Wallet balance too low" },
      },
      errors: [
        { http: 200, code: "status 1", desc: "SMS sent and charged" },
        { http: 202, code: "status 3", desc: "Not confirmed; do not resend, check SMS history" },
        { http: 400, code: "invalid_number / invalid_message", desc: "Wrong number format or empty/too long message" },
        { http: 401, code: "invalid_key", desc: "Missing, unknown or revoked key" },
        { http: 402, code: "insufficient_balance", desc: "Add money to your wallet" },
        { http: 429, code: "rate_limited", desc: "60+ requests in 30 s; locked 60 s" },
        { http: 502, code: "sms_failed", desc: "Gateway rejected; fully refunded" },
        { http: 503, code: "maintenance", desc: "Custom SMS paused by admin" },
      ],
      code: {
        curl: `# GET\ncurl --max-time 30 "${smsUrl}?key=${sampleKey}&number=017XXXXXXXX&msg=Hello%20from%20ARAFAT"\n\n# POST (JSON)\ncurl --max-time 30 -X POST "${smsUrl}" -H "content-type: application/json" \\\n  -d '{"key":"${sampleKey}","number":"017XXXXXXXX","msg":"Hello from ARAFAT"}'`,
        python: `import os, uuid, requests\n\nr = requests.post("${smsUrl}", json={\n    "key": os.environ["ARAFAT_API_KEY"],\n    "number": "017XXXXXXXX",\n    "msg": "Hello from ARAFAT",\n    "request_id": str(uuid.uuid4()),\n}, timeout=30).json()\n\nif r["status"] == 1: print("Sent, charged", r["Charged"])\nelif r["status"] == 3: print("Not confirmed, do not resend")\nelse: print("Error", r["error"], r["message"])`,
        javascript: `const r = await fetch("${smsUrl}", {\n  method: "POST",\n  headers: { "content-type": "application/json" },\n  body: JSON.stringify({ key: process.env.ARAFAT_API_KEY, number: "017XXXXXXXX", msg: "Hello from ARAFAT", request_id: crypto.randomUUID() }),\n  signal: AbortSignal.timeout(30_000),\n}).then(x => x.json());\nconsole.log(r.status === 1 ? "Sent" : r.status === 3 ? "Not confirmed" : r.error);`,
        php: `<?php\n$q = http_build_query(["key" => getenv("ARAFAT_API_KEY"), "number" => "017XXXXXXXX", "msg" => "Hello from ARAFAT"]);\n$res = json_decode(file_get_contents("${smsUrl}?" . $q), true);\nprint_r($res);`,
      },
    },
    params: [
      { name: "uid", required: true, type: "string", desc: "Free Fire player UID (5–16 digits)" },
      { name: "key", required: true, type: "string", desc: "Your personal API key (fx_live_…)" },
      { name: "package", required: false, type: "uuid", desc: "Package ID from the list below. Default: cheapest instant 220-like package. Big packages (1540+ / membership) become auto-like: first 220 now, then 220 daily at 04:30 AM BD" },
      { name: "day", required: false, type: "7 – 9999", desc: "Any number of days (minimum 7, maximum 9999). Buys 220 likes per day for that many days, e.g. day=30 = 30 days / 6600 likes. Price = days × 220-like rate. Overrides package. Below 7 is rejected (400 invalid_days), nothing charged" },
    ],
    membershipParams: [
      { name: "key", required: true, type: "string", desc: "Your personal API key" },
      { name: "uid", required: false, type: "string", desc: "Only show packages for this UID" },
      { name: "all", required: false, type: "0 | 1", desc: "1 = also include finished packages" },
    ],
    responses: {
      delivered: { status: 1, UID: "123456789", PlayerNickname: "ARAFAT•King", LikesBeforeCommand: 18635, LikesAfterCommand: 18835, LikesGivenByAPI: 200, Charged: 4, Balance: 96, OrderNo: 10452 },
      already: { status: 2, UID: "123456789", Region: "BD", message: "UID already received likes today", LikesGivenByAPI: 0, Charged: 0, Balance: 100 },
      error: { status: 0, error: "insufficient_balance", balance: 2.5, required: 4, short: 1.5 },
      pending: { status: 2, note: "Same UID called a 2nd time before 04:00 AM Dhaka: no upstream call, no charge, instant reply. Retry after 04:00 AM." },
      auto: { status: 4, message: "Auto-like package active. First 220 likes sent now, then 220 every day at 04:30 AM Asia/Dhaka until finished.", UID: "123456789", PlayerNickname: "ARAFAT•King", Package: "7 Day Auto-Like", Days: 7, TotalLikes: 1540, OrderNo: 10460, Charged: 28, Balance: 72, Membership: { OrderNo: 10460, UID: "123456789", PlayerNickname: "ARAFAT•King", TotalLikes: 1540, DeliveredLikes: 220, RemainingLikes: 1320, LikesPerDay: 220, ProgressPercent: 14, EstimatedDaysLeft: 6, Status: "active", NextBatch: "Daily 04:30 AM Asia/Dhaka" } },
      membership: { status: 1, Count: 1, ActiveCount: 1, TotalLikes: 1600, DeliveredLikes: 400, RemainingLikes: 1200, Memberships: [{ OrderNo: 10460, UID: "123456789", PlayerNickname: "ARAFAT•King", Package: "1600 Likes", TotalLikes: 1600, DeliveredLikes: 400, RemainingLikes: 1200, LikesPerDay: 220, ProgressPercent: 25, EstimatedDaysLeft: 6, Status: "active", LastBatchLikes: 220, LastBatchDate: "2026-10-23", NextBatch: "Daily 04:30 AM Asia/Dhaka" }] },
    },
    errors: [
      { http: 200, code: "status 1", desc: "Instant likes delivered; charged only for delivered likes" },
      { http: 200, code: "status 2", desc: "Same UID already called today (even 0 likes). No charge. Retry after 04:00 AM Dhaka" },
      { http: 200, code: "status 4", desc: "Auto-like package activated (first 220 now, 220 daily). Track with /membership" },
      { http: 202, code: "status 3", desc: "Delivery still running; check My Orders, do not resend" },
      { http: 400, code: "invalid_request / invalid_package / order_unavailable", desc: "Bad UID, package, maintenance or UID not found" },
      { http: 400, code: "invalid_days", desc: "day below 7, above 9999 or not a whole number. Minimum 7 days; nothing charged" },
      { http: 401, code: "invalid_key", desc: "Missing, unknown or revoked key" },
      { http: 402, code: "insufficient_balance", desc: "Wallet too low; response includes balance, required, short. 10 of these in 1 minute lock the account 5 minutes" },
      { http: 403, code: "account_unavailable", desc: "Account suspended or no longer eligible" },
      { http: 409, code: "order_in_progress", desc: "An order for this UID is already running" },
      { http: 429, code: "rate_limited", desc: "10 no-balance order calls in 1 minute: locked 5 minutes (retry_after shows seconds left)" },
      { http: 502, code: "delivery_failed", desc: "Delivery failed; full automatic refund" },
    ],
    code: {
      curl: `# Order likes (instant 220)\ncurl --max-time 30 "${url}"\n\n# Order an auto-like package\ncurl --max-time 30 "${url}&package=PACKAGE_ID"\n\n# Order any number of days (7 to 9999), e.g. 30 days\ncurl --max-time 30 "${url}&day=30"\n\n# My memberships\ncurl --max-time 30 "${mUrl}"`,
      python: `import os, time, requests\n\nBASE = "${baseUrl.replace(/\/like$/, "")}"\nKEY = os.environ["ARAFAT_API_KEY"]\n\nr = requests.get(BASE + "/like", params={"uid": "123456789", "key": KEY}, timeout=30).json()\nif r["status"] == 1: print("Sent", r["LikesGivenByAPI"], "to", r["PlayerNickname"])\nelif r["status"] == 2: print("Already sent today")\nelif r["status"] == 4: print("Auto-like active", r["Membership"])\nelse: print("Error", r.get("error"), r.get("message"))\n\ntime.sleep(3)\nm = requests.get(BASE + "/membership", params={"key": KEY}, timeout=30).json()\nfor x in m.get("Memberships", []):\n    print(x["UID"], x["PlayerNickname"], f'{x["DeliveredLikes"]}/{x["TotalLikes"]}', "left", x["RemainingLikes"])`,
      go: `package main\n\nimport (\n\t"encoding/json"\n\t"fmt"\n\t"net/http"\n\t"net/url"\n\t"os"\n\t"time"\n)\n\nconst base = "${baseUrl.replace(/\/like$/, "")}"\n\ntype Membership struct {\n\tOrderNo        int    \`json:"OrderNo"\`\n\tUID            string \`json:"UID"\`\n\tPlayerNickname string \`json:"PlayerNickname"\`\n\tPackage        string \`json:"Package"\`\n\tTotalLikes     int    \`json:"TotalLikes"\`\n\tDeliveredLikes int    \`json:"DeliveredLikes"\`\n\tRemainingLikes int    \`json:"RemainingLikes"\`\n\tStatus         string \`json:"Status"\`\n}\n\ntype MembershipResp struct {\n\tStatus      int          \`json:"status"\`\n\tMemberships []Membership \`json:"Memberships"\`\n}\n\nvar client = &http.Client{Timeout: 30 * time.Second}\n\nfunc get(path string, q url.Values, out any) error {\n\tq.Set("key", os.Getenv("ARAFAT_API_KEY"))\n\tres, err := client.Get(base + path + "?" + q.Encode())\n\tif err != nil {\n\t\treturn err\n\t}\n\tdefer res.Body.Close()\n\treturn json.NewDecoder(res.Body).Decode(out)\n}\n\nfunc main() {\n\tvar like map[string]any\n\t_ = get("/like", url.Values{"uid": {"123456789"}}, &like)\n\tfmt.Println("like:", like["status"], like["message"], like["LikesGivenByAPI"])\n\ttime.Sleep(3 * time.Second)\n\n\tvar m MembershipResp\n\t_ = get("/membership", url.Values{}, &m)\n\tfor _, x := range m.Memberships {\n\t\tfmt.Printf("%s (%s): %d/%d, left %d\\n", x.UID, x.PlayerNickname, x.DeliveredLikes, x.TotalLikes, x.RemainingLikes)\n\t}\n}`,
      php: `<?php\n$q = http_build_query([\n  "uid" => "123456789",\n  "key" => getenv("ARAFAT_API_KEY"),\n]);\n$ch = curl_init("${baseUrl}?" . $q);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\ncurl_setopt($ch, CURLOPT_TIMEOUT, 30);\n$res = json_decode(curl_exec($ch), true);\nprint_r($res);`,
      javascript: `const BASE = "${baseUrl.replace(/\/like$/, "")}";\nconst KEY = process.env.ARAFAT_API_KEY;\nconst call = async (path, p = {}) => (await fetch(BASE + path + "?" + new URLSearchParams({ ...p, key: KEY }), { signal: AbortSignal.timeout(30_000) })).json();\n\nconst r = await call("/like", { uid: "123456789" });\nconsole.log(r.status, r.message ?? r.LikesGivenByAPI);\nawait new Promise(s => setTimeout(s, 3000));\nconst m = await call("/membership");\nfor (const x of m.Memberships ?? []) console.log(x.UID, x.PlayerNickname, x.DeliveredLikes + "/" + x.TotalLikes);`,
    },
    aiNote: AI_NOTE,
  };
}
