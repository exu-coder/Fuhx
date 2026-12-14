import * as React from 'react'
import { Img, Section, Text } from '@react-email/components'

export const LOGO_URL = 'https://fflikesbd.shop/favicon.png'
export const BrandHeader = () => (
  <Section style={{ textAlign: 'center', padding: '8px 0 4px' }}>
    <Img src={LOGO_URL} width="72" height="72" alt="ARAFAT SHOP" style={{ margin: '0 auto', borderRadius: '18px' }} />
    <Text style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '3px', color: '#b3122e', margin: '14px 0 2px' }}>ARAFAT SHOP</Text>
    <Text style={{ fontSize: '13px', color: '#6b7280', margin: '0 0 18px' }}>Free Fire Likes · TCP · Glory — Trusted Store</Text>
    <div style={{ height: '3px', background: '#b3122e', borderRadius: '3px' }} />
  </Section>
)
export const BrandFooter = () => (
  <Text style={{ fontSize: '12px', color: '#9ca3af', textAlign: 'center', margin: '32px 0 0', borderTop: '1px solid #f1e4e7', paddingTop: '16px' }}>
    ARAFAT SHOP · fflikesbd.shop · Telegram @arafat_contact
  </Text>
)
export const S = {
  main: { backgroundColor: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif' },
  container: { padding: '24px 24px', maxWidth: '520px', margin: '0 auto' },
  h1: { fontSize: '22px', fontWeight: 'bold' as const, color: '#111827', margin: '20px 0 12px' },
  text: { fontSize: '15px', color: '#374151', lineHeight: '1.6', margin: '0 0 18px' },
  code: { fontFamily: 'Courier New, monospace', fontSize: '34px', fontWeight: 'bold' as const, letterSpacing: '10px', color: '#111827', background: '#fdf2f4', border: '1px solid #f5d0d8', borderRadius: '12px', padding: '18px 0', textAlign: 'center' as const, margin: '0 0 12px' },
  button: { backgroundColor: '#b3122e', color: '#ffffff', fontSize: '15px', fontWeight: 'bold' as const, borderRadius: '10px', padding: '14px 26px', textDecoration: 'none', display: 'inline-block' },
  warn: { fontSize: '13px', color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '12px 14px', margin: '22px 0 0', lineHeight: '1.5' },
  muted: { fontSize: '13px', color: '#6b7280', lineHeight: '1.5', margin: '0 0 8px' },
}
