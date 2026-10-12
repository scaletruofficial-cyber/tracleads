ALTER TABLE public.workspace_members DROP CONSTRAINT IF EXISTS workspace_members_role_check;
UPDATE public.workspace_members SET role = 'manager' WHERE role = 'admin';
UPDATE public.workspace_members SET role = 'sales_agent' WHERE role = 'member';
ALTER TABLE public.workspace_members ALTER COLUMN role SET DEFAULT 'sales_agent';
ALTER TABLE public.workspace_members ADD CONSTRAINT workspace_members_role_check
  CHECK (role IN ('owner','manager','sales_agent','support_staff','viewer'));

ALTER TABLE public.workspace_members
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS full_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS joined_at timestamptz NOT NULL DEFAULT now();
UPDATE public.workspace_members m SET joined_at = m.created_at,
  email = coalesce((SELECT u.email FROM auth.users u WHERE u.id = m.user_id), ''),
  full_name = coalesce((SELECT p.full_name FROM public.profiles p WHERE p.id = m.user_id), '');
ALTER TABLE public.workspace_members ADD CONSTRAINT workspace_members_status_check
  CHECK (status IN ('active','inactive'));

-- Permission catalogue
CREATE TABLE public.role_permissions (
  role text NOT NULL,
  permission text NOT NULL,
  PRIMARY KEY (role, permission)
);
GRANT SELECT ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can read the permission catalogue" ON public.role_permissions
  FOR SELECT TO authenticated USING (true);

INSERT INTO public.role_permissions (role, permission)
SELECT r, p FROM (VALUES
 ('owner'),('manager'),('sales_agent'),('support_staff'),('viewer')) AS roles(r),
 LATERAL unnest(CASE r
  WHEN 'owner' THEN ARRAY['dashboard.view','leads.view','leads.edit','contacts.view','contacts.edit','companies.view','companies.edit','deals.view','deals.edit','tasks.view','tasks.edit','calendar.view','calendar.edit','reports.view','team.view','team.manage','settings.view','settings.manage']
  WHEN 'manager' THEN ARRAY['dashboard.view','leads.view','leads.edit','contacts.view','contacts.edit','companies.view','companies.edit','deals.view','deals.edit','tasks.view','tasks.edit','calendar.view','calendar.edit','reports.view','team.view','settings.view']
  WHEN 'sales_agent' THEN ARRAY['dashboard.view','leads.view','leads.edit','contacts.view','contacts.edit','companies.view','companies.edit','deals.view','deals.edit','tasks.view','tasks.edit','calendar.view','calendar.edit','settings.view']
  WHEN 'support_staff' THEN ARRAY['dashboard.view','contacts.view','contacts.edit','companies.view','tasks.view','tasks.edit','calendar.view','settings.view']
  ELSE ARRAY['dashboard.view','leads.view','contacts.view','companies.view','deals.view','tasks.view','calendar.view','reports.view','settings.view']
 END) AS p;

CREATE OR REPLACE FUNCTION public.has_permission(_workspace_id uuid, _user_id uuid, _permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT exists (
    SELECT 1 FROM public.workspace_members m
    JOIN public.role_permissions rp ON rp.role = m.role
    WHERE m.workspace_id = _workspace_id AND m.user_id = _user_id
      AND m.status = 'active' AND rp.permission = _permission);
$$;

CREATE OR REPLACE FUNCTION public.my_permissions(_workspace_id uuid)
RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT rp.permission FROM public.workspace_members m
  JOIN public.role_permissions rp ON rp.role = m.role
  WHERE m.workspace_id = _workspace_id AND m.user_id = auth.uid() AND m.status = 'active';
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(_workspace_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT exists (SELECT 1 FROM public.workspace_members m
    WHERE m.workspace_id = _workspace_id AND m.user_id = _user_id AND m.status = 'active');
$$;

DROP POLICY IF EXISTS "Users can view their workspace memberships" ON public.workspace_members;
CREATE POLICY "Members see own row and teammates with team access" ON public.workspace_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission(workspace_id, auth.uid(), 'team.view'));

-- Owner trigger also stores name/email snapshot
CREATE OR REPLACE FUNCTION public.add_workspace_owner_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.workspace_members (workspace_id, user_id, role, status, email, full_name)
  VALUES (NEW.id, NEW.owner_id, 'owner', 'active',
    coalesce((SELECT email FROM auth.users WHERE id = NEW.owner_id), ''),
    coalesce((SELECT full_name FROM public.profiles WHERE id = NEW.owner_id), ''))
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'owner', status = 'active';
  RETURN NEW;
END; $$;

-- Invitations
CREATE TABLE public.workspace_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','manager','sales_agent','support_staff','viewer')),
  message text,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','cancelled')),
  invited_by uuid NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workspace_invitations_ws_idx ON public.workspace_invitations(workspace_id);
GRANT SELECT ON public.workspace_invitations TO authenticated;
GRANT ALL ON public.workspace_invitations TO service_role;
ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team viewers can see invitations" ON public.workspace_invitations
  FOR SELECT TO authenticated USING (public.has_permission(workspace_id, auth.uid(), 'team.view'));

CREATE OR REPLACE FUNCTION public.invite_member(_workspace_id uuid, _email text, _full_name text, _role text, _message text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _tok text; _e text := lower(trim(_email));
BEGIN
  IF NOT public.has_permission(_workspace_id, auth.uid(), 'team.manage') THEN RAISE EXCEPTION 'permission_denied'; END IF;
  IF _role NOT IN ('owner','manager','sales_agent','support_staff','viewer') THEN RAISE EXCEPTION 'invalid_role'; END IF;
  IF _e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR length(trim(_full_name)) = 0 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF exists (SELECT 1 FROM public.workspace_members WHERE workspace_id = _workspace_id AND lower(email) = _e) THEN
    RAISE EXCEPTION 'already_member'; END IF;
  UPDATE public.workspace_invitations SET status = 'cancelled'
   WHERE workspace_id = _workspace_id AND lower(email) = _e AND status = 'pending';
  INSERT INTO public.workspace_invitations (workspace_id, email, full_name, role, message, invited_by)
  VALUES (_workspace_id, _e, trim(_full_name), _role, nullif(trim(coalesce(_message,'')), ''), auth.uid())
  RETURNING token INTO _tok;
  RETURN _tok;
END; $$;

CREATE OR REPLACE FUNCTION public.cancel_invitation(_invitation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM public.workspace_invitations WHERE id = _invitation_id AND status = 'pending';
  IF _ws IS NULL OR NOT public.has_permission(_ws, auth.uid(), 'team.manage') THEN RAISE EXCEPTION 'permission_denied'; END IF;
  UPDATE public.workspace_invitations SET status = 'cancelled' WHERE id = _invitation_id;
END; $$;

CREATE OR REPLACE FUNCTION public.resend_invitation(_invitation_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _ws uuid; _tok text;
BEGIN
  SELECT workspace_id INTO _ws FROM public.workspace_invitations WHERE id = _invitation_id AND status = 'pending';
  IF _ws IS NULL OR NOT public.has_permission(_ws, auth.uid(), 'team.manage') THEN RAISE EXCEPTION 'permission_denied'; END IF;
  UPDATE public.workspace_invitations
     SET token = encode(gen_random_bytes(24), 'hex'), expires_at = now() + interval '7 days'
   WHERE id = _invitation_id RETURNING token INTO _tok;
  RETURN _tok;
END; $$;

CREATE OR REPLACE FUNCTION public.change_member_role(_member_id uuid, _role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.workspace_members;
BEGIN
  SELECT * INTO m FROM public.workspace_members WHERE id = _member_id;
  IF m.id IS NULL OR NOT public.has_permission(m.workspace_id, auth.uid(), 'team.manage') THEN RAISE EXCEPTION 'permission_denied'; END IF;
  IF m.user_id = auth.uid() THEN RAISE EXCEPTION 'cannot_change_self'; END IF;
  IF _role NOT IN ('owner','manager','sales_agent','support_staff','viewer') THEN RAISE EXCEPTION 'invalid_role'; END IF;
  IF exists (SELECT 1 FROM public.workspaces w WHERE w.id = m.workspace_id AND w.owner_id = m.user_id) THEN
    RAISE EXCEPTION 'cannot_change_creator'; END IF;
  UPDATE public.workspace_members SET role = _role WHERE id = _member_id;
END; $$;

CREATE OR REPLACE FUNCTION public.set_member_status(_member_id uuid, _status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.workspace_members;
BEGIN
  SELECT * INTO m FROM public.workspace_members WHERE id = _member_id;
  IF m.id IS NULL OR NOT public.has_permission(m.workspace_id, auth.uid(), 'team.manage') THEN RAISE EXCEPTION 'permission_denied'; END IF;
  IF m.user_id = auth.uid() THEN RAISE EXCEPTION 'cannot_change_self'; END IF;
  IF _status NOT IN ('active','inactive') THEN RAISE EXCEPTION 'invalid_status'; END IF;
  IF exists (SELECT 1 FROM public.workspaces w WHERE w.id = m.workspace_id AND w.owner_id = m.user_id) THEN
    RAISE EXCEPTION 'cannot_change_creator'; END IF;
  UPDATE public.workspace_members SET status = _status WHERE id = _member_id;
END; $$;

CREATE OR REPLACE FUNCTION public.get_invitation(_token text)
RETURNS TABLE (workspace_name text, full_name text, email text, role text, message text, status text, expires_at timestamptz, inviter_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT w.business_name::text, i.full_name, i.email, i.role, i.message, i.status, i.expires_at,
         coalesce((SELECT p.full_name::text FROM public.profiles p WHERE p.id = i.invited_by), '')
  FROM public.workspace_invitations i JOIN public.workspaces w ON w.id = i.workspace_id
  WHERE i.token = _token;
$$;

CREATE OR REPLACE FUNCTION public.accept_invitation(_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i public.workspace_invitations; _email text; _name text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT * INTO i FROM public.workspace_invitations WHERE token = _token FOR UPDATE;
  IF i.id IS NULL OR i.status <> 'pending' THEN RAISE EXCEPTION 'invitation_unavailable'; END IF;
  IF i.expires_at < now() THEN RAISE EXCEPTION 'invitation_expired'; END IF;
  SELECT email INTO _email FROM auth.users WHERE id = auth.uid();
  IF lower(_email) <> lower(i.email) THEN RAISE EXCEPTION 'email_mismatch'; END IF;
  SELECT full_name INTO _name FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.workspace_members (workspace_id, user_id, role, status, email, full_name)
  VALUES (i.workspace_id, auth.uid(), i.role, 'active', lower(_email), coalesce(nullif(_name,''), i.full_name))
  ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active';
  UPDATE public.workspace_invitations SET status = 'accepted', accepted_at = now() WHERE id = i.id;
  RETURN i.workspace_id;
END; $$;

REVOKE EXECUTE ON FUNCTION public.invite_member, public.cancel_invitation, public.resend_invitation,
  public.change_member_role, public.set_member_status, public.accept_invitation, public.my_permissions FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_member, public.cancel_invitation, public.resend_invitation,
  public.change_member_role, public.set_member_status, public.accept_invitation, public.my_permissions,
  public.has_permission, public.get_invitation TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_invitation TO anon;