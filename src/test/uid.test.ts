import { describe, it, expect, vi, afterEach } from 'vitest';
import { lookupPlayer, parsePlayerResponse } from '@/lib/uid.server';
const response = { error: false, status: 200, msg: 'id_found', data: { id: '11541929589', username: '⸙FsㅤFᴜʜxㅤ모' } };
afterEach(()=>vi.unstubAllGlobals());
describe('TopupHunt UID verification',()=>{
 it('returns the provider nickname and matching UID',()=>{
  expect(parsePlayerResponse(response,'11541929589')).toEqual({nickname:'⸙FsㅤFᴜʜxㅤ모',uid:'11541929589',openId:''});
 });
 it('rejects mismatched IDs and provider errors',()=>{
  expect(parsePlayerResponse(response,'123456789')).toBeNull();
  expect(parsePlayerResponse({...response,error:true},'11541929589')).toBeNull();
 });
 it('sends playerid and the required host headers from the server',async()=>{
  const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify(response)));vi.stubGlobal('fetch',fetcher);
  expect((await lookupPlayer('11541929589'))?.uid).toBe('11541929589');
  expect(fetcher).toHaveBeenCalledWith('https://apis.topuphunt.com/api/game-id-checker',expect.objectContaining({method:'POST',body:'{"playerid":"11541929589"}',headers:expect.objectContaining({Origin:'https://topuphunt.com',Referer:'https://topuphunt.com/','Content-Type':'application/json','User-Agent':expect.stringContaining('Chrome/120.0.0.0')})}));
 });
 it('returns a recoverable failure on timeout',async()=>{vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('timeout')));expect(await lookupPlayer('11541929589')).toBeNull();});
});
