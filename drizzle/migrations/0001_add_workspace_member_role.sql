-- Workspace roles live in the membership table, never on profiles.
ALTER TABLE public.workspace_members
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member';

COMMENT ON COLUMN public.workspace_members.role IS
  'Workspace-scoped role: owner, admin, member or viewer. Set by the workspace creator trigger; team management UI arrives in a later sprint.';

-- Backfill before the constraint so existing rows satisfy it.
UPDATE public.workspace_members m
   SET role = 'owner'
  FROM public.workspaces w
 WHERE w.id = m.workspace_id
   AND w.owner_id = m.user_id;

ALTER TABLE public.workspace_members
  ADD CONSTRAINT workspace_members_role_check
  CHECK (role IN ('owner', 'admin', 'member', 'viewer'));

-- The person who creates a workspace is recorded as its owner member.
CREATE OR REPLACE FUNCTION public.add_workspace_owner_member()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (NEW.id, NEW.owner_id, 'owner')
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'owner';
  RETURN NEW;
END;
$function$;