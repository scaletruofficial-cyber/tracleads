# Finish remix setup, then complete Sprint 3

## Where things actually stand

- All Sprint 3 code survived the remix: team page, invite flow, permissions
  context, role-aware sidebar, no-access screen, tests.
- The new database carried over all 5 tables and all 12 database functions.
- Two problems from the remix:
  1. The four copied migration files from the old project are back, so the
     cleanup done before the remix needs to be redone.
  2. The permission catalogue table is empty in the new database (0 rows).
     Every permission check reads it, so the workspace would act fully
     locked-down — dashboards, leads, team, everything. This must be fixed
     before anything else works.
- The database has no users, workspaces, or members yet — a clean slate.

## Step 1 — Redo the migration cleanup

Delete the four copied migration SQL files and reset the migration journal to
an empty set, exactly as done before the remix. The database already has the
full schema, so nothing needs re-applying; this just gives the new project a
clean migration history going forward.

## Step 2 — Restore the missing permission data

Insert the role permission catalogue rows into the existing table (same seed
as the original project: five business roles — owner, manager, sales agent,
support staff, viewer — with their permission lists). This is a data fix, not
a schema change. After it, permission checks work again.

## Step 3 — Verify Sprint 3 end-to-end on the new backend

- Run the existing unit tests (team wording, role labels).
- Confirm the build is clean and the preview has no console/runtime errors.
- Live walkthrough with real accounts:
  1. Sign up → verify email → create workspace.
  2. Team page shows the owner; invite a member with a role.
  3. Open the invite link in a fresh session, sign up, accept, land in the
     same workspace.
  4. Check the invited member's sidebar matches their role, the owner sees
     member details, role change and status actions work, and self-demotion /
     last-owner removal are blocked.

## Step 4 — Close out

- Add the Sprint 3 entry to the roadmap once verified.
- Invitation emails currently work as copy-and-share links (as planned).
  Sending real invite emails needs a sender domain on the project — flagged,
  not built, unless you ask for it.

## Not in this sprint

Leads, contacts, companies, deals, tasks, calendar, reports content,
notifications, billing, Super Admin console. Those stay as-is.
