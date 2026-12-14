import * as React from 'react'
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from '@react-email/components'
import { BrandHeader, BrandFooter, S } from './brand'

interface RecoveryEmailProps { siteName: string; confirmationUrl: string; recipient?: string }

export const RecoveryEmail = ({ siteName, confirmationUrl, recipient }: RecoveryEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Reset your {siteName} password</Preview>
    <Body style={S.main}>
      <Container style={S.container}>
        <BrandHeader />
        <Heading style={S.h1}>Password reset request</Heading>
        <Text style={S.text}>We received a request to reset the password for your {siteName} account{recipient ? <> (<strong>{recipient}</strong>)</> : null}.</Text>
        <Text style={S.text}>If this is your account and you made this request, click the button below. You will be verified and signed in automatically, then you can set a new password.</Text>
        <Section style={{ textAlign: 'center' }}>
          <Button style={S.button} href={confirmationUrl}>Verify &amp; Reset Password</Button>
        </Section>
        <Text style={S.warn}>If you did not request this, never click this link. Do not forward this email to anyone. Your password will stay unchanged.</Text>
        <BrandFooter />
      </Container>
    </Body>
  </Html>
)
export default RecoveryEmail
