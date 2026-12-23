# Sprint 3 — Roles, Permissions & Team

Goal: an owner can invite people to their workspace with a role, they accept and join that same workspace, and everyone sees only what their role allows. The database enforces it, not just the screen.

## What you'll get

1. **Five business roles**: Business Owner/Admin, Manager, Sales Agent, Support Staff, Viewer. Super Admin exists only as a platform role and never shows in the role picker.
2. **Team page** (sidebar → Team): a list of members with name, email, role, status (Active / Pending / Inactive), date joined, and a "•••" menu. On phones it becomes stacked cards, not a squeezed table. If nobody else is on the team yet: "Build your team" with an Invite Member button. No fake people.
3. **Invite Member** (owners only): full name, email, role (with a one-line description of each), optional message, a review step, then Send Invitation. The invite shows as Pending, with a Copy invite link button and Resend / Cancel options.
4. **Accepting an invite** (`/invite/<code>`): shows the workspace name and role. Already signed in → Accept. Has an account → Sign in, then join. New → Create account, then join. Invited people never see "Create your workspace," and nobody gets a second account. Invites expire after 7 days and show as Expired; used or cancelled links show a clear message.
5. **Member details panel**: name, email, role, status, joined date, workspace, and a plain-English summary of what the role can do. Actions: Change role (with a note that this changes access), Deactivate (with a confirmation), Reactivate, Resend invite. Deactivating keeps all history and only blocks access. The owner can't demote or deactivate themselves.
6. **Role-aware workspace**: sidebar items and buttons match the person's permissions, Invite and edit controls are hidden from people who can't use them, and a friendly "You don't have access to this" screen replaces raw errors.

## Invitation emails

Every invite gets a copyable link, so it works right away. Sending the invite by email needs a sender domain set up on your project; I'll check during the build. If it isn't set up, I'll leave link-sharing working and ask you before setting up email.

## Not in this sprint

Leads, contacts, companies, deals, tasks, calendar, reports, notifications, billing, Super Admin console, customer portal. Those pages stay as they are now. The dashboard design doesn't change.

## Technical details

- Migration: widen `workspace_members.role` to `owner|manager|sales_agent|support_staff|viewer` (map existing `admin`→`manager`, `member`→`sales_agent`). Add `status` (`active|inactive`, default active), `full_name`/`email` snapshot, `joined_at`.
- New `role_permissions` table (role, permission) seeded with keys like `team.view`, `team.manage`, `leads.read/write`, `contacts.*`, `deals.*`, `tasks.*`, `reports.view`, `settings.manage`. One SECURITY DEFINER `has_permission(workspace_id, user_id, perm)` that only counts active members. Later modules reuse it in their access rules.
- New `workspace_invitations` table: workspace_id, email, full_name, role, message, token (random), status (`pending|accepted|cancelled`), expires_at, invited_by. Expired is worked out from expires_at.
- Access rules: members only see their own workspace's rows, and only for active memberships. Invites, role changes, and deactivation happen through server functions that check `has_permission(..., 'team.manage')`, block self-demotion and removing the last owner, and use the logged-in user's database client. Accepting an invite goes through a SECURITY DEFINER `accept_invitation(token)` that checks the email matches, the invite is pending and not expired, then adds or reactivates the membership.
- Front end: `usePermissions()` reads the permission list for the current membership. `<Can perm>` wrapper plus `PermissionDenied` component. Sidebar config gets `perm` on each item. `_workspace` gate sends deactivated members to a "no access" screen. Signup/login keep a `?invite=` parameter so people land back on accept, and the create-workspace step is skipped for them.
- Email: if a sender domain exists, use the Lovable transactional email template "workspace-invitation"; otherwise only the copy link.
- Tests: permission matrix per role (e.g., Viewer can't do `team.manage`, Manager can do `leads.write`), invite expiry after 7 days, Super Admin not in the assignable roles list.
- Roadmap: add Sprint 3 entries.
