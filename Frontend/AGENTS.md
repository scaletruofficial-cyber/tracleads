<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> A row-level security policy must never read another RLS-protected table
> directly. Cross-table membership checks go through `SECURITY DEFINER` helper
> functions in `public` (`is_workspace_member`, `owns_workspace`), so a policy on
> one table does not re-trigger the other table's policies — that recursion makes
> every read of those tables fail.
<!-- LOVABLE:END -->

- All auth and CRM data goes through the external Tracleads REST API via `src/lib/api.ts` (base `VITE_API_URL`); role checks in `src/lib/roles.ts` only hide controls. Why: the user's own backend is the source of truth and enforces permissions.

- Contacts and Companies share browser-safe validation and partial-update helpers in `src/lib/crm.ts` and reusable forms in `src/components/crm`; invalidate list, detail and relationship queries after writes. Why: association edits must stay consistent without replacing the external API.

- Deals use browser-safe domain and validation helpers in `src/lib/deals.ts`, reusable forms in `src/components/deals`, and the documented REST API for persistence. Why: keep deal rules consistent while the user's backend remains authoritative for workspace isolation and permissions.
