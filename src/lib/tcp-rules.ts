import { z } from 'zod';
export const TCP_TIMEOUT_MS = 25000;
export const TCP_ORDER_TIMEOUT_MS = 300000;
export const tcpUid = z.string().trim().regex(/^\d{5,15}$/, 'UID must contain 5–15 digits');
export const tcpDetails = z.object({ name: z.string().trim().min(1).max(9), guild_join: z.boolean(), guildid: z.string().trim().default(''), friend_uids: z.array(tcpUid).min(1).max(2).transform(v => [...new Set(v)]) }).superRefine((v,c) => { if(v.guild_join && !/^\d{5,15}$/.test(v.guildid)) c.addIssue({code:'custom',path:['guildid'],message:'Guild ID must contain 5–15 digits'}); });
export const tcpConfigSchema = z.object({ normal_base: z.number().int().min(1).max(100000), reseller_base: z.number().int().min(1).max(100000), durations: z.array(z.number().int().min(1).max(365)).min(1).max(12), reset_limits: z.record(z.number().int().min(0).max(1000)), notice: z.string().max(4000), photo: z.string().max(1500000).default(''), panel_url: z.string().default('') });
export const TCP_FIXED_PRICES: Record<number, number> = { 15: 200, 30: 300 };
export const TCP_VOICE_DAYS = 30;
export const TCP_VOICE_PRICE = 600;
export type TcpBotType = 'normal'|'voice';
export function tcpBotPrice(type: TcpBotType, base: number, days: number) { return type==='voice' ? (days===TCP_VOICE_DAYS ? TCP_VOICE_PRICE : 0) : tcpPrice(base, days); }
export function tcpPurchasePath(type: string) { return type==='voice' ? '/VOICE' : '/REGULER'; }
export const TCP_DEFAULT_FRIEND = '11111111111';
export function tcpPrice(base: number, days: number) { return TCP_FIXED_PRICES[days] ?? Math.round(base * days / 30); }
export function tcpTimer(days: number) { return `${days}d`; }
export function tcpRemainingDays(expires: string, now = Date.now()) { return Math.max(0, Math.ceil((Date.parse(expires)-now)/86400000)); }
export function tcpResetBlocked(reset: string|null, restart: string|null, now=Date.now()) { return Math.max(reset ? Date.parse(reset)+40*60000:0, restart ? Date.parse(restart)+20*60000:0) > now; }
export function tcpPanelOutcome(raw: unknown): 'ok'|'rejected'|'unknown' { if(raw && typeof raw==='object' && 'ok' in raw) { if(raw.ok===true) return 'ok'; if(raw.ok===false) return 'rejected'; } return 'unknown'; }
export function tcpRestartBlocked(restart: string|null, now=Date.now()) { return !!restart && Date.parse(restart)+30*60000 > now; }
export function tcpPanelMsg(raw: unknown): string { return raw && typeof raw==='object' && 'msg' in raw && typeof raw.msg==='string' ? raw.msg.slice(0,500) : ''; }
export function tcpPanelName(raw: unknown): string|null { const d=raw && typeof raw==='object' && 'data' in raw ? (raw as {data?:{bot?:{name?:unknown}}}).data : undefined; const n=d?.bot?.name; return typeof n==='string' && n.length>0 && n.length<=30 ? n : null; }
export function tcpBotNotFound(raw: unknown) { return !!raw && typeof raw==='object' && (('error' in raw && raw.error==='bot_not_found') || ('msg' in raw && raw.msg==='bot_not_found')); }
export function tcpPanelUrl(base: string) { const u = new URL(base); if(!['http:','https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash || (u.pathname!=='/' && u.pathname!=='')) throw new Error('Panel URL must be an HTTP(S) origin'); if(['localhost','127.0.0.1','0.0.0.0','169.254.169.254','[::1]'].includes(u.hostname) || /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)) throw new Error('Private network destinations are not allowed'); return u.origin; }
