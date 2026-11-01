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

- Lead writes go only through SECURITY DEFINER RPCs (create_lead, update_lead, assign_lead, add_lead_follow_up) called from `src/lib/leads.functions.ts`; tables have SELECT-only RLS. Why: permission and own-or-assigned rules live in one place in the database.
