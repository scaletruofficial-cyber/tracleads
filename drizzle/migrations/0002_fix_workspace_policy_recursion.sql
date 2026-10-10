-- The workspaces SELECT policy queried workspace_members and the
-- workspace_members SELECT policy queried workspaces, so each policy re-checked
-- the other table's RLS and every read failed with infinite recursion.
-- SECURITY DEFINER helpers read the other table directly and break the loop.
CREATE OR REPLACE FUNCTION public.owns_workspace(_workspace_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT exists (
    SELECT 1 FROM public.workspaces w
     WHERE w.id = _workspace_id
       AND w.owner_id = _user_id
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT exists (
    SELECT 1 FROM public.workspace_members m
     WHERE m.workspace_id = _workspace_id
       AND m.user_id = _user_id
  );
$function$;

COMMENT ON FUNCTION public.owns_workspace(uuid, uuid) IS
  'Security-definer membership check used by RLS policies; reads workspaces without re-triggering its policies.';
COMMENT ON FUNCTION public.is_workspace_member(uuid, uuid) IS
  'Security-definer membership check used by RLS policies; reads workspace_members without re-triggering its policies.';

GRANT EXECUTE ON FUNCTION public.owns_workspace(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Workspace members can view their workspaces" ON public.workspaces;
CREATE POLICY "Workspace members can view their workspaces"
  ON public.workspaces FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_workspace_member(id, auth.uid()));

DROP POLICY IF EXISTS "Users can view their workspace memberships" ON public.workspace_members;
CREATE POLICY "Users can view their workspace memberships"
  ON public.workspace_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.owns_workspace(workspace_id, auth.uid()));