import { requestProof } from "./proof";
import { trap } from './trap';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { requireAdminGate } from './admin.server';
import { smsInput } from './sms-rules';

async function admin() { const { supabaseAdmin } = await import('@/integrations/supabase/client.server'); return supabaseAdmin as any; }
async function config(db: any) { const { data, error } = await db.from('sms_config').select('*').eq('id', 1).single(); if (error) throw new Error('SMS unavailable'); return data; }

export const getSmsInfo = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { smsPriceFor } = await import('./sms.server');
  const p = await smsPriceFor(context.userId);
  return { ...p, configured: !!process.env['SMS_API_KEY'] };
});

export const sendSms = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth, requestProof])
  .inputValidator(d => trap(() => smsInput.extend({ request_key: z.string().uuid() }).parse(d)))
  .handler(async ({ data, context }) => {
    await (await import('./spam.server')).spamWatch(context.userId, 'sms');
    const { runSms } = await import('./sms.server');
    const r = await runSms(context.userId, data.number, data.message, data.request_key);
    return { status: r.status };
  });

export const getSmsAdmin = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ page: z.number().int().min(0).max(10000), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await requireAdminGate(context); const c = await config(db);
    let q = db.from('sms_messages').select('id,user_id,number,message,price,status,gateway_response,created_at').order('created_at', { ascending: false }).range(data.page * 50, data.page * 50 + 49);
    if (data.date) { const s = new Date(`${data.date}T00:00:00+06:00`); q = q.gte('created_at', s.toISOString()).lt('created_at', new Date(s.getTime() + 864e5).toISOString()); }
    const { data: rows } = await q; const ids = [...new Set((rows ?? []).map((r: any) => r.user_id))];
    const { data: ps } = ids.length ? await db.from('profiles').select('id,display_name,support_pin').in('id', ids) : { data: [] };
    const pm = new Map((ps ?? []).map((p: any) => [p.id, p]));
    return { price: Number(c.price), maintenance: c.maintenance, success_field: c.success_field, masked: `${new URL(c.api_url).hostname}***`, rows: (rows ?? []).map((r: any) => ({ ...r, by: pm.get(r.user_id) ?? null })) };
  });

export const saveSmsAdmin = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ price: z.number().positive().max(1000), maintenance: z.boolean(), success_field: z.string().min(1).max(50), api_url: z.string().url().startsWith('https://').optional().or(z.literal('')) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await requireAdminGate(context);
    const row: any = { id: 1, price: Math.round(data.price * 100) / 100, maintenance: data.maintenance, success_field: data.success_field, updated_at: new Date().toISOString() };
    if (data.api_url) row.api_url = data.api_url;
    const { error } = await db.from('sms_config').upsert(row); if (error) throw new Error('Save failed');
    return { ok: true };
  });

/** Signed in: the caller's own SMS history (no gateway internals). */
export const mySmsHistory = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { data } = await db.from('sms_messages').select('id,number,price,status,created_at').eq('user_id', context.userId).order('created_at', { ascending: false }).limit(100);
    return ((data ?? []) as { id: string; number: string; price: number; status: string; created_at: string }[]).map((r) => ({ ...r, price: Number(r.price) }));
  });
