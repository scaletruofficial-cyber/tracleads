# Sprint roadmap

- [x] Sprint 0: Foundation and design system
- [x] Sprint 1: Public website and self-service entry experience
- [x] Sprint 2: Authentication and onboarding implementation
- [x] Sprint 2 leftovers: role label read from real data, workspace/profile load failures shown instead of ignored, fixed the workspace access rules that blocked every read, signed-in end-to-end check
- [x] Export Dashboard, Leads, Login, and Workspace Setup as separate portfolio images
- [x] Write the Tracleads case study copy in the SCALETRU master template
- [x] Sprint 3: Roles, permissions & team — five business roles with database-enforced permissions, team page with invite flow (7-day links, resend/cancel), member details panel with role change and deactivation, role-aware sidebar and access-denied screen, invite-aware signup
- [x] Remix setup: cleared copied migrations into a fresh empty set, reconnected the backend, restored the permission catalogue data, verified the full signup → workspace → invite → accept flow end-to-end
- [x] Sprint 4: Leads management — leads list (search, filters, sorting, 25-per-page), add-lead panel, lead detail with edit, status, assignment and follow-up notes; server-enforced permissions and workspace isolation
- [x] Invitation emails — now sent by the user's own backend
- [x] Switch to the user's REST API (core): sign-in, sign-up, password reset, email verification, accept invite, leads (incl. convert/delete), team, dashboard
- [ ] Point the app at the live API address — waiting on the user's hosted API URL
- [ ] API phase 2: tasks, calendar, reports page/export, settings, integrations, audit log, live updates, platform admin
- [ ] Google sign-in — not in the API guide yet (button shows "coming soon")

- [x] Sprint 5 frontend: Contacts & Companies lists, forms, details, owner selection, relationships, persisted-count queries, search/filter/sort/pagination, duplicate warning and guarded deletion; 41 unit tests and fixture-backed desktop/mobile browser checks passed
- [ ] Sprint 5 live persistence, permissions, tenant isolation and atomic relationship-safe deletion — blocked on hosted API address and external backend access
- [ ] Sprint 6: Deals & Pipeline — implement the documented /deals API integration, pipeline/list views, record forms and detail screen
- [ ] Sprint 6 live verification — blocked until the hosted API address is available
