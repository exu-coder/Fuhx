import * as React from 'react'
import { Body, Button, Column, Container, Head, Heading, Html, Preview, Row, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BrandFooter, BrandHeader, S } from './brand'

interface Props {
  orderId?: number | string; item?: string; category?: string; uid?: string; player?: string
  likes?: number; price?: number; payment?: string; status?: string; delivered?: number; refunded?: number; date?: string
}

const Line = ({ k, v }: { k: string; v?: React.ReactNode }) =>
  v === undefined || v === null || v === '' ? null : (
    <Row style={{ borderBottom: '1px solid #f6e7ea' }}>
      <Column style={{ padding: '10px 0', fontSize: '13px', color: '#6b7280' }}>{k}</Column>
      <Column style={{ padding: '10px 0', fontSize: '14px', color: '#111827', fontWeight: 700, textAlign: 'right' }}>{v}</Column>
    </Row>
  )

const color = (s = '') => /complete|success|deliver/i.test(s) ? '#047857' : /fail|refund|cancel/i.test(s) ? '#b91c1c' : '#b45309'

const Receipt = (p: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`Order #${p.orderId ?? ''} receipt — ${p.item ?? 'ARAFAT SHOP'}`}</Preview>
    <Body style={S.main}>
      <Container style={S.container}>
        <BrandHeader />
        <Heading style={S.h1}>Thanks for your order!</Heading>
        <Text style={S.text}>Here is your receipt. Keep the order ID for support.</Text>
        <Section style={{ background: '#fdf2f4', border: '1px solid #f5d0d8', borderRadius: '14px', padding: '16px 18px', textAlign: 'center' }}>
          <Text style={{ fontSize: '12px', color: '#6b7280', margin: 0, letterSpacing: '2px' }}>ORDER ID</Text>
          <Text style={{ fontSize: '28px', fontWeight: 800, color: '#b3122e', margin: '4px 0' }}>#{p.orderId ?? '—'}</Text>
          <Text style={{ display: 'inline-block', fontSize: '12px', fontWeight: 700, color: color(p.status), border: `1px solid ${color(p.status)}`, borderRadius: '99px', padding: '3px 12px', margin: 0, textTransform: 'uppercase' }}>{p.status ?? 'processing'}</Text>
        </Section>
        <Section style={{ marginTop: '18px' }}>
          <Line k="Item" v={p.item} />
          <Line k="Category" v={p.category} />
          <Line k="Player UID" v={p.uid} />
          <Line k="Nickname" v={p.player} />
          <Line k="Likes ordered" v={p.likes ? p.likes.toLocaleString() : undefined} />
          <Line k="Delivered" v={p.delivered !== undefined && p.delivered !== null ? Number(p.delivered).toLocaleString() : undefined} />
          <Line k="Payment" v={p.payment} />
          <Line k="Refunded" v={p.refunded ? `৳${p.refunded}` : undefined} />
          <Line k="Date" v={p.date} />
        </Section>
        <Section style={{ background: '#111827', borderRadius: '12px', padding: '14px 18px', marginTop: '18px' }}>
          <Row>
            <Column style={{ color: '#e5e7eb', fontSize: '14px' }}>Total paid</Column>
            <Column style={{ color: '#ffffff', fontSize: '22px', fontWeight: 800, textAlign: 'right' }}>৳{p.price ?? 0}</Column>
          </Row>
        </Section>
        <Section style={{ textAlign: 'center', marginTop: '24px' }}>
          <Button href="https://fflikesbd.shop/orders" style={S.button}>View My Orders</Button>
        </Section>
        <Text style={S.warn}>ARAFAT SHOP will never ask for your password or payment PIN. Didn't place this order? Contact @arafat_contact on Telegram.</Text>
        <BrandFooter />
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: Receipt,
  subject: (d: Record<string, any>) => `Order #${d['orderId'] ?? ''} receipt — ARAFAT SHOP`,
  displayName: 'Order receipt',
  previewData: { orderId: 10234, item: '1600 Likes', category: 'Free Fire Likes', uid: '1234567890', player: 'ARAFAT', likes: 1600, price: 32, payment: 'Wallet', status: 'completed', delivered: 1600, date: '06 Nov 2026, 12:30 AM' },
} satisfies TemplateEntry
