# Tracleads — Sprint 0: Foundation & Design System

Build the complete visual and application foundation for Tracleads. No CRM data logic, no auth backend, no notifications engine. Every piece created here is meant to be extended, not replaced, by later sprints.

## Design system

- Tokens in `src/styles.css` (oklch equivalents of the exact hex values): Primary `#4F7CFF`, Deep `#3159D8`, Mint `#45D6B0`, Soft Blue `#EEF3FF`, Soft Mint `#E9FBF6`, Background `#F7F9FC`, Surface `#FFFFFF`, Text `#172033`, Muted `#667085`, Border `#E6EAF0`, plus warning/destructive semantic states only.
- Inter loaded via a `<link>` in the root route; type scale (display, page heading, section heading, body, label, metric) exposed as reusable classes.
- Radius 10–14px, subtle borders, very soft shadows, generous spacing, minimal outline icons (lucide). No gradients, glassmorphism, or neon.
- All components consume tokens — no hardcoded color utilities anywhere.

## Application shell

- Persistent left sidebar + header + content area, as a route layout that all workspace routes nest under.
- Sidebar: workspace identity block ("CVC Real Estate" with a switcher UI that is visually complete but not yet wired), grouped nav — MAIN (Dashboard, Leads, Contacts, Companies, Deals), WORK (Tasks, Calendar), INSIGHTS (Reports), MANAGE (Team, Settings) — active state uses Soft Blue background with Primary Blue text, hover state, collapsed-rail state, profile area at the bottom.
- Header: page title / breadcrumb slot, search entry point, notifications bell with empty-state popover (UI only), user avatar menu.
- Responsive: sidebar becomes an off-canvas drawer on tablet/mobile with a hamburger trigger; content, tables and touch targets adapt intentionally rather than shrinking.

## Page layout system

Reusable layouts used by every placeholder page so future modules drop straight in:
- Standard page: title, description, primary action, filter/control bar, content region.
- Detail page: back/breadcrumb, title, status, actions, main + secondary column.
- Empty page: icon, headline, explanation, primary action.

## Component library

One consistent version of each: buttons (primary/secondary/tertiary/destructive), text and search inputs, select, multi-select, checkbox, radio, toggle, badge, status indicator, avatar, tooltip, dropdown, tabs, card, metric card, table + pagination, modal, drawer, toast, alert, confirmation dialog, skeleton loaders (table/card/detail/dashboard), empty state, error state, timeline item, page header, section header. Each supports default, hover, focus, active, disabled, loading, error and success states with accessible contrast.

## Routes

- `/` redirects to `/dashboard` (replaces the template placeholder).
- Workspace routes under the shell: `/dashboard`, `/leads`, `/contacts`, `/companies`, `/deals`, `/tasks`, `/calendar`, `/reports`, `/team`, `/settings` — each an intentional-looking page using the layout system and the appropriate empty state. No CRM logic, no fabricated data tables.
- Auth routes under a separate brand-styled layout (not the dashboard shell): `/auth/login`, `/auth/signup`, `/auth/verify-email`, `/auth/reset-password` — UI only, ready for Sprint 1 to connect.
- Platform/Super Admin context stays structurally separate; no Super Admin screens built this sprint.
- Every route gets its own `head()` with a Tracleads-specific title and description.

## Technical notes

- TanStack Router file routes; shell implemented as a pathless layout route rendering `<Outlet />`, so later sprints add auth guards at that boundary without touching pages.
- Design tokens live in `src/styles.css`; shadcn components in `src/components/ui` are re-themed rather than duplicated. Tracleads-specific composites go in `src/components/app/*` and layout primitives in `src/components/layout/*`.
- Navigation config is a single typed array (label, icon, path, group, future permission key) so RBAC filtering can be applied later without editing the sidebar.
- Workspace context is a small typed provider with a hardcoded current workspace, shaped to be swapped for real data in a later sprint.
- Toasts via sonner, mounted once in the root route.
- No backend, no database, no auth logic this sprint.

## Out of scope (per sprint definition)

CRM data logic, Leads/Contacts/Deals/Reports functionality, billing, integrations, notification logic, real-time events, automation, Super Admin, customer portal.

## Stop condition

Work stops at the end of Sprint 0 for review; no automatic continuation into Sprint 1.
