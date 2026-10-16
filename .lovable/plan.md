# Sprint 4: Leads Management

Build the Leads module inside the existing workspace (replacing the current Leads placeholder page), with the database as the source of truth and every rule enforced on the server. Email-delivery setup for invitations stays parked for later.

## What users get

- **Leads page** (existing sidebar item): title, "Track and follow up with potential customers.", and an "Add lead" button shown only to people allowed to create.
- **List**: table on desktop, stacked cards on mobile. Columns: name, email/phone, status, source, assignee, created, next follow-up.
- **Search** by name, email, phone. **Filters** for status, source, assignee, shown as removable chips with "Reset". **Sorting** on name, created, updated, next follow-up. **Pagination** of 25 per page, loaded from the server.
- Search, filter, sort and page are kept in the address bar, so they're still there when you come back from a lead.
- **Add lead** side panel: name, email, phone, company, inquiry, source (defaults to Manual entry), status (defaults to New), assignee (if allowed), next follow-up date and note. Errors show next to each field, and your entries stay put if saving fails.
- **Lead detail page**: all fields, created and updated times, who created it, an edit form, quick status change, assignment control, and a follow-up section (note history showing who wrote each note and when, plus a next follow-up date).
- States for loading, empty workspace, no results, errors with retry, access denied, and save confirmations.

## Statuses and sources

- Statuses: New, Contacted, Qualified, Unqualified, Converted.
- Sources: Website inquiry, Landing page, Referral, Manual entry, Import / integration, Unknown.
- Each one is stored as a fixed value and shown with a friendly label. Status chips always show text, so color is never the only signal.

## Permissions (extends the Sprint 3 model)

| Role | View | Create / edit | Assign | Follow-ups |
|---|---|---|---|---|
| Owner | all | all | yes | yes |
| Manager | all | all | yes | yes |
| Sales Agent | all | create; edit leads assigned to them or created by them | no | on leads they can edit |
| Support Staff | all | no | no | yes |
| Viewer | all | no | no | no |

This adds two new permission entries: `leads.assign` (Owner, Manager) and `leads.followup` (Owner, Manager, Sales Agent, Support Staff). Support Staff also gets `leads.view`. Existing entries are unchanged.

## Out of scope

Contacts and companies, deals, tasks and calendar, dashboard numbers, website capture or webhooks, exports, billing, bulk editing, and deleting leads (the current architecture has no archive pattern).

## Technical details

- **Tables**:
  - `leads`: id, workspace_id, name, email, phone, company_name, inquiry, notes, status, source, source_detail, assigned_to, next_follow_up_at, created_by, updated_by, created_at, updated_at.
    - Status and source are limited to the allowed values.
    - A check makes sure each lead has a name plus at least one of email, phone or inquiry.
    - Indexes on (workspace_id, created_at), (workspace_id, status), (workspace_id, assigned_to) and (workspace_id, next_follow_up_at). Trigram search indexes are added if the extension is available; otherwise search uses ilike.
    - An updated_at trigger.
  - `lead_follow_ups`: id, lead_id, workspace_id, note, next_follow_up_at, created_by, created_by_name, created_at.
  - Grants go to authenticated users. RLS reads use `has_permission(workspace_id, auth.uid(), 'leads.view')`. There are no direct write policies.
- **Writes** go through security-definer RPCs: `create_lead`, `update_lead` (partial: only the fields that are sent), `assign_lead`, `add_lead_follow_up`.
  - Each one checks membership and permissions, plus the agent's own-or-assigned rule.
  - The assignee must be an active member of the same workspace.
  - `workspace_id` and `created_by` are set on the server: create takes the workspace ID and checks membership, and update takes the workspace from the lead row.
- **Server functions**: `src/lib/leads.functions.ts` (requireSupabaseAuth + zod) for list (filters, sort, range, exact count), get, create, update, assign and follow-up. `src/lib/leads.ts` holds shared enums, labels, the zod schema and `canEditLead`.
- **Routes**: `_workspace.leads.tsx` becomes the list with validated search params. New `_workspace.leads_.$leadId.tsx` is the detail page. Data loads with TanStack Query and is refreshed after changes.
- **Verification**:
  - Unit tests for the schema and permission helpers.
  - Playwright end to end: owner creates, edits, assigns and follows up; a lead survives a page refresh.
  - A Sales Agent can't edit someone else's lead; a Viewer sees no actions.
  - Direct RPC calls are rejected for a lead in another workspace (guessed ID).
  - Test data is cleaned up afterwards, and roadmap.md is updated.
