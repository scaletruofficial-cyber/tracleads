# Connect Tracleads to your own backend (core first)

Your backend replaces the built-in sign-in and database completely. This round covers sign-in, account pages, leads, team and dashboard. Contacts, companies, deals, tasks, calendar, reports export, settings, integrations, live updates and platform admin come next round.

## Important limitation
Your backend isn't hosted yet, so the app will point at `http://localhost:5000/api`. The online preview cannot reach your computer, so screens will show a "can't reach server" message in the preview until you host it. It works when you run the app locally next to your backend. When you host it, only one address changes.

## What changes for you
- Sign up, log in, log out, forgot/reset password, verify email, accept invite all use your backend.
- Google sign-in button stays visible but disabled with "Coming soon" (marked TODO).
- Leads page, lead details, add/edit, status changes and assignment use your backend's lead fields (status: new, contacted, qualified, unqualified, converted; plus value). A "Convert to deal" action is added.
- Follow-up history on leads isn't in your guide, so that part is removed and marked TODO.
- Team page: list members, invite by email and role, pending invites, cancel, change role or disable. Invite emails are sent by your backend; the copyable link goes away.
- Dashboard shows your backend's summary numbers for admin and manager; other roles see a simple welcome.
- Menu follows your guide's role rules (admin = workspace owner). Trial countdown, unverified-email banner, "Upgrade" read-only banner, "workspace suspended" screen and rate-limit messages are added.
- The current accounts, "Demo Accout" workspace and its lead stop being used (not deleted).

## Technical details
- `VITE_API_URL` (default `http://localhost:5000/api`) with a single `src/lib/api.ts` client: bearer header, single-flight refresh on `TOKEN_EXPIRED`, clear + redirect on other 401s, 204 handling, `{data, meta}` / `{error}` parsing, typed `ApiError` with field details for forms.
- Token store (memory + localStorage, read in effects only) and a new auth context backed by `GET /auth/me`; `src/contexts/auth.tsx` and `workspace.tsx` rewritten on top of it, keeping their public shape where possible so screens change little. Single-workspace model replaces the workspace switcher.
- Routes: `/reset-password`, `/verify-email`, `/accept-invite` (token in query); old `/invite/$token` and create-workspace step removed (register takes workspaceName).
- Permissions computed client-side from role per guide section 3; global handlers for 402/403/429.
- Leads/team/dashboard queries via TanStack Query against the API; remove Supabase server functions (`leads.functions.ts`, `invite.functions.ts`, email templates) and `attachSupabaseAuth` usage. Lovable Cloud stays connected but unused.
- Update `src/lib/leads.ts` schemas and tests to the new fields/statuses; update AGENTS.md rule (backend is external REST API) and roadmap.md with the next-round list.
