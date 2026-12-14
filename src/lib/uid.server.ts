import { z } from 'zod';
export const playerResponse = z.object({
  error: z.literal(false), status: z.literal(200),
  data: z.object({ id: z.string().regex(/^\d{5,16}$/), username: z.string().trim().min(1).max(120) }),
});
export function parsePlayerResponse(value: unknown, requestedUid: string) {
  const parsed = playerResponse.safeParse(value);
  if (!parsed.success || parsed.data.data.id !== requestedUid) return null;
  return { nickname: parsed.data.data.username, uid: parsed.data.data.id, openId: '' };
}
export async function lookupPlayer(uid: string) {
  try {
    const response = await fetch('https://apis.topuphunt.com/api/game-id-checker', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://topuphunt.com', Referer: 'https://topuphunt.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({ playerid: uid }), signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return null;
    return parsePlayerResponse(await response.json(), uid);
  } catch { return null; }
}
