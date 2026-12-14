// @vitest-environment node
import { expect, it } from 'vitest';
import { smsInput, smsPricePaise, parseSmsResponse, SMS_DEFAULT_PRICE_PAISE, SMS_TIMEOUT_MS } from '@/lib/sms-rules';
it('default SMS price is exactly BDT 1.30', () => { expect(SMS_DEFAULT_PRICE_PAISE).toBe(130); expect(smsPricePaise('1.30')).toBe(130); });
it('admin decimal prices retain exact cents', () => { expect(smsPricePaise('2.05')).toBe(205); expect(() => smsPricePaise('1.305')).toThrow(); });
it('accepts 11 digit BD number', () => expect(smsInput.safeParse({number:'01712345678',message:'Hello'}).success).toBe(true));
it.each(['0171234567','017123456789','02712345678','0171234567a'])('rejects %s', number => expect(smsInput.safeParse({number,message:'Hello'}).success).toBe(false));
it('rejects blank messages', () => expect(smsInput.safeParse({number:'01712345678',message:' \n '}).success).toBe(false));
it('accepts 1000 Unicode characters, rejects 1001', () => { expect(smsInput.safeParse({number:'01712345678',message:'𐐀'.repeat(1000)}).success).toBe(true); expect(smsInput.safeParse({number:'01712345678',message:'𐐀'.repeat(1001)}).success).toBe(false); });
it('request timeout is 25 seconds', () => expect(SMS_TIMEOUT_MS).toBe(25000));
it.each([true,1,'true','1','yes','ok','success','sent',' SENT '])('normalizes %s', success => expect(parseSmsResponse(200,JSON.stringify({success}))).toBe('sent'));
it('supports mapped success field', () => expect(parseSmsResponse(200,'{"ok":"yes"}','ok')).toBe('sent'));
it('false is a definite rejection', () => expect(parseSmsResponse(200,'{"success":false}')).toBe('rejected'));
it('unknown JSON is uncertain', () => expect(parseSmsResponse(200,'{"response":"maybe"}')).toBe('uncertain'));
it('non-JSON remains uncertain until fallback implemented', () => expect(parseSmsResponse(200,'SMS accepted')).toBe('uncertain'));
