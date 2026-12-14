import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
export const Route=createFileRoute('/api/public/nagorikpay')({
  staticData: { sitemap: false },server:{handlers:{POST:async({request})=>{
 if(Number(request.headers.get('content-length')||0)>16384)return new Response('Too large',{status:413});
 const body=await request.text();if(body.length>16384)return new Response('Too large',{status:413});
 const {validWebhook,confirmGatewayPayment,gatewayKey}=await import('@/lib/gateway.server');
 let key:string;try{key=process.env['NAGORIKPAY_WEBHOOK_SECRET']||gatewayKey();}catch{return new Response('Not configured',{status:503});}
 if(!validWebhook(request.headers.get('X-NagorikPay-Timestamp')||'',request.headers.get('X-NagorikPay-Signature')||'',body,key))return new Response('Unauthorized',{status:401});
 let value:Record<string,unknown>;try{value=body.trim().startsWith('{')?JSON.parse(body):Object.fromEntries(new URLSearchParams(body));}catch{return new Response('Invalid payload',{status:400});}
 const txn=value['transactionId']??value['transaction_id'];
 const input=z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/).safeParse(txn);
 if(!input.success)return new Response('Invalid payload',{status:400});
 if(String(value['status']??'completed').toLowerCase()!=='completed')return new Response('ok',{status:200});
 try{await confirmGatewayPayment(input.data);return new Response('ok',{status:200});}catch(e){console.error('nagorikpay webhook',e);return new Response('Confirmation unavailable',{status:503});}
}}}});
