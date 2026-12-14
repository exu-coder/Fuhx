import * as React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from '@react-email/components'
import { BrandHeader, BrandFooter, S } from './brand'

interface SignupEmailProps { siteName: string; siteUrl: string; recipient: string; confirmationUrl: string; token?: string }

export const SignupEmail = ({ siteName, recipient, confirmationUrl, token }: SignupEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your {siteName} verification code: {token ?? ''}</Preview>
    <Body style={S.main}>
      <Container style={S.container}>
        <BrandHeader />
        <Heading style={S.h1}>Welcome to {siteName}!</Heading>
        <Text style={S.text}>Use this verification code to finish creating your account for <strong>{recipient}</strong>:</Text>
        {token ? <Text style={S.code}>{token}</Text> : null}
        <Text style={S.muted}>Enter this code on the sign-up screen. It is valid for a short time only.</Text>
        <Text style={{ ...S.text, margin: '26px 0 14px', textAlign: 'center' }}><strong>Or skip the code</strong> — tap the button below and your account will be verified and signed in automatically, on any browser.</Text>
        <Section style={{ textAlign: 'center' }}>
          <Button style={S.button} href={confirmationUrl}>Verify &amp; Sign In Automatically</Button>
        </Section>
        <Text style={S.warn}>If you did not create a {siteName} account, do NOT click the button and do not share this code. You can safely ignore this email.</Text>
        <BrandFooter />
      </Container>
    </Body>
  </Html>
)
export default SignupEmail
