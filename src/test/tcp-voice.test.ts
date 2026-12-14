import { describe, it, expect } from 'vitest';
import { tcpBotPrice, tcpPurchasePath } from '@/lib/tcp-rules';
describe('TCP voice bot', () => {
  it('voice bot is 30 days for ৳600', () => { expect(tcpBotPrice('voice', 400, 30)).toBe(600); expect(tcpBotPrice('voice', 400, 15)).toBe(0); });
  it('normal bot keeps 15=৳200, 30=৳300', () => { expect(tcpBotPrice('normal', 400, 15)).toBe(200); expect(tcpBotPrice('normal', 400, 30)).toBe(300); });
  it('routes to the right panel path', () => { expect(tcpPurchasePath('voice')).toBe('/VOICE'); expect(tcpPurchasePath('normal')).toBe('/REGULER'); });
});
