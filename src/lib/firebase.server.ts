// Server-only Firebase Realtime Database access for Telegram-linked accounts.
// Credentials come from FIREBASE_SERVICE_ACCOUNT_JSON + FIREBASE_DATABASE_URL (server env only).
// Never import this file from client code; never return raw Firebase responses to the client.

let cachedToken: { token: string; exp: number } | null = null;

function creds() {
  const raw = process.env['FIREBASE_SERVICE_ACCOUNT_JSON'];
  const db = process.env['FIREBASE_DATABASE_URL'];
  if (!raw || !db) throw new Error('Telegram login is not configured yet. Contact the shop owner.');
  const sa = JSON.parse(raw) as { client_email: string; private_key: string };
  if (!sa.client_email || !sa.private_key) throw new Error('Firebase credentials are invalid.');
  return { sa, db: db.replace(/\/+$/, '') };
}

function b64url(input: string | ArrayBuffer): string {
  let bin: string;
  if (typeof input === 'string') bin = btoa(unescape(encodeURIComponent(input)));
  else {
    const bytes = new Uint8Array(input);
    let s = '';
    for (const byte of bytes) s += String.fromCharCode(byte);
    bin = btoa(s);
  }
  return bin.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToDer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.exp > Date.now() + 60000) return cachedToken.token;
  const { sa } = creds();
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToDer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const jwt = `${header}.${claims}.${b64url(sig)}`;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`,
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error('Firebase authentication failed.');
  const j = await r.json() as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error('Firebase authentication failed.');
  cachedToken = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cachedToken.token;
}

async function fbGet(path: string): Promise<{ value: unknown; etag: string | null }> {
  const token = await accessToken();
  const { db } = creds();
  const r = await fetch(`${db}/${path}.json?access_token=${encodeURIComponent(token)}`, {
    headers: { 'X-Firebase-ETag': 'true' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error('Firebase read failed.');
  return { value: await r.json(), etag: r.headers.get('ETag') };
}

async function fbPut(path: string, value: unknown, etag?: string): Promise<boolean> {
  const token = await accessToken();
  const { db } = creds();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (etag) headers['if-match'] = etag;
  const r = await fetch(`${db}/${path}.json?access_token=${encodeURIComponent(token)}`, {
    method: 'PUT', headers, body: JSON.stringify(value),
    signal: AbortSignal.timeout(15000),
  });
  if (r.status === 412) return false; // etag conflict — retry
  if (!r.ok) throw new Error('Firebase write failed.');
  return true;
}

function safeId(telegramId: string): string {
  if (!/^\d{3,20}$/.test(telegramId)) throw new Error('Invalid Telegram ID.');
  return telegramId;
}

/** Successful bot deposits live in transactions/{id}, not users/{id}/total_deposit. */
export async function fbGetDepositTotal(telegramId: string): Promise<number> {
  const { telegramDepositTotal } = await import('./api-rules');
  const { value } = await fbGet(`transactions/${safeId(telegramId)}`);
  return telegramDepositTotal(value);
}

export async function fbGetSecret(telegramId: string): Promise<string | null> {
  const { value } = await fbGet(`users/${safeId(telegramId)}/secret_code`);
  if (value === null || value === undefined) return null;
  return String(value);
}

export async function fbGetBalance(telegramId: string): Promise<number> {
  const { value } = await fbGet(`users/${safeId(telegramId)}/balance`);
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** Owner backup only; caller must verify the private owner chat before importing this helper. */
export async function fbExportRoot(): Promise<unknown> {
  return (await fbGet('')).value;
}

/**
 * Atomically adjust a Telegram user's Firebase balance with an idempotency key.
 * Uses ETag conditional writes (compare-and-swap) so the website and the Telegram
 * bot can never double-spend the same taka, and retries with the same key never
 * charge twice. Returns ok:false when the balance is insufficient (deduct only).
 */
async function adjustBalance(
  telegramId: string, delta: number, key: string, allowNegative = false,
): Promise<{ ok: boolean; balance: number }> {
  const id = safeId(telegramId);
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  if (!safeKey || !Number.isFinite(delta)) throw new Error('Invalid balance adjustment.');
  for (let attempt = 0; attempt < 8; attempt++) {
    const { value, etag } = await fbGet('');
    if (!etag || !value || typeof value !== 'object') throw new Error('Balance unavailable.');
    const root = value as Record<string, any>;
    const receipt = root['order_charges']?.[id]?.[safeKey];
    if (receipt && typeof receipt === 'object') return { ok: true, balance: Number(receipt.balance ?? 0) };
    const bal = Number(root['users']?.[id]?.balance ?? 0);
    if (!Number.isFinite(bal)) throw new Error('Balance unavailable.');
    const next = Math.round((bal + delta) * 100) / 100;
    // Credits always apply (they reduce any dues); only debits may be refused.
    if (delta < 0 && next < 0 && !allowNegative) return { ok: false, balance: bal };
    root['users'] ??= {}; root['users'][id] ??= {};
    root['users'][id].balance = next;
    root['order_charges'] ??= {}; root['order_charges'][id] ??= {};
    root['order_charges'][id][safeKey] = { delta, balance: next, at: Date.now() };
    // Balance and receipt commit together; a lost response can safely replay this key.
    if (await fbPut('', root, etag)) return { ok: true, balance: next };
  }
  throw new Error('Balance is busy right now. Please try again in a moment.');
}

export function fbDeductBalance(telegramId: string, amount: number, key: string, allowNegative = false) {
  return adjustBalance(telegramId, -Math.abs(amount), key, allowNegative);
}

export function fbCreditBalance(telegramId: string, amount: number, key: string) {
  return adjustBalance(telegramId, Math.abs(amount), key);
}

/** TCP requires the receipt and balance in ONE conditional write, never separate writes. */
export async function fbTcpCharge(telegramId: string, amount: number, key: string, allowNegative = false): Promise<{ok:boolean;balance:number}> {
  const id=safeId(telegramId); if(!Number.isFinite(amount)||amount<=0||!/^tcp-[a-f0-9-]{36}$/.test(key))throw new Error('Invalid TCP charge');
  for(let attempt=0;attempt<8;attempt++){
    const {value,etag}=await fbGet(''); if(!etag || !value || typeof value!=='object')throw new Error('TCP balance unavailable');
    const root=value as Record<string,any>; const receipt=root['order_charges']?.[id]?.[key];
    if(receipt){if(receipt.delta!==-amount)throw new Error('TCP charge identity mismatch');return {ok:receipt.ok!==false,balance:Number(receipt.balance)};}
    const balance=Number(root['users']?.[id]?.balance);if(!Number.isFinite(balance))throw new Error('TCP balance unavailable');const paid=allowNegative||balance>=amount;
    const next=paid?Math.round((balance-amount)*100)/100:balance;
    root['users'][id].balance=next;root['order_charges']??={};root['order_charges'][id]??={};root['order_charges'][id][key]={delta:-amount,balance:next,ok:paid,at:Date.now()};
    if(await fbPut('',root,etag))return {ok:paid,balance:next};
  }
  throw new Error('TCP balance is busy; retry the same purchase');
}
