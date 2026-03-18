// EMAIL STUB — integration point for transactional email delivery.
//
// Replace the body of sendInviteEmail with your provider's SDK call.
// This function is called immediately after the invite token is written
// to Firestore. The token and accept URL are already persisted at that point,
// so a failure here does not invalidate the invite — the owner can resend.
//
// Expected providers: Resend, SendGrid, Postmark, Nodemailer, AWS SES.
// None are installed. Add your chosen provider and wire it up here.

export interface InviteEmailPayload {
  to: string           // invitee email address
  workspaceName: string
  role: string
  acceptUrl: string    // full URL: {origin}/accept?token={token}
}

export async function sendInviteEmail(payload: InviteEmailPayload): Promise<void> {
  // STUB: logs the accept URL to the console during development so the flow
  // can be exercised without a real email provider.
  console.log('[EMAIL STUB] Invite created for:', payload.to)
  console.log('[EMAIL STUB] Accept URL:', payload.acceptUrl)

  // REPLACE WITH YOUR PROVIDER — examples:
  //
  // Resend:
  //   import { Resend } from 'resend'
  //   const resend = new Resend(process.env.RESEND_API_KEY)
  //   await resend.emails.send({
  //     from: 'noreply@yourdomain.com',
  //     to: payload.to,
  //     subject: `You've been invited to ${payload.workspaceName}`,
  //     html: `<a href="${payload.acceptUrl}">Accept invite</a>`,
  //   })
  //
  // SendGrid:
  //   import sgMail from '@sendgrid/mail'
  //   sgMail.setApiKey(process.env.SENDGRID_API_KEY)
  //   await sgMail.send({ to: payload.to, from: '...', subject: '...', html: '...' })
}
