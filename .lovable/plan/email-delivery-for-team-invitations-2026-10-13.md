# Email delivery for team invitations

## Goal
Send a branded invitation email when a teammate is invited (and when an invitation is resent), while keeping the existing copy-and-share invite link exactly as it works today.

## Step 1 — Sender domain (needs you)
Sending email requires a domain you own (e.g. yourcompany.com) — there is no free or shared sender domain. After approving this plan, I'll open the email setup dialog so you can pick your domain. DNS verification then continues automatically in the background (Cloud → Emails); emails start sending once it completes. Everything below is built immediately without waiting for DNS.

If you don't own a domain yet: Project Settings → Domains → Buy new domain (paid plans), or any external registrar.

## Step 2 — Email scaffolding
- Scaffold the app-email foundation (template registry, server-only send helper, preview route). This adds the `@lovable.dev/email-js` and React Email packages.

## Step 3 — Invitation email template
- New `workspace-invitation` template in Tracleads' brand: workspace name, inviter name, role being granted, personal message (when provided), and a clear "Accept invitation" button linking to the invite URL.
- Notes the link expires in 7 days. The unsubscribe footer is added automatically on every send and cannot be removed.

## Step 4 — Wire sending into the invite flow
- Add a server function that creates the invitation (via the existing `invite_member` database function, unchanged) and then sends the email with the invite link. The invite link's base address is taken from the incoming request, so it works on preview, published, and custom domains.
- Team page "Send Invitation" calls this server function instead of calling the database directly — the returned token still drives the existing "Invitation ready / Copy link" screen unchanged.
- "Resend invitation" gets the same treatment: renews the invite and sends a fresh email.
- Email send failure never blocks the invitation itself: the invite is created first, the link is always shown and copyable; if the email can't be sent (e.g. domain still verifying), the UI says so and the link remains the fallback.

## Step 5 — Verify
- Unit tests still pass; build clean.
- Live walkthrough: owner invites a new teammate → email send attempted, invite link still shown and copyable → invited user signs up via the link and lands in the workspace with the restricted sidebar (same as the Sprint 3 flow).
- Confirm the send outcome is visible in Cloud → Emails (sends go through once the domain finishes verifying).

## Technical notes
- Email sending lives only in server code; the browser never picks a template or recipient — it submits the same invite form fields it does today.
- `invite_member` / `resend_invitation` database functions, RLS, roles, and the Team page layout are untouched.
- Delivery, retries, and unsubscribe handling are managed by Lovable's email infrastructure; no email tables or queues are added to the database.
