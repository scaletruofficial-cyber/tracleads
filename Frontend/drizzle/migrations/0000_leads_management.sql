CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text,
  phone text,
  company_name text,
  inquiry text,
  notes text,
  status text NOT NULL DEFAULT 'new',
  source text NOT NULL DEFAULT 'manual',
  source_detail text,
  assigned_to uuid,
  next_follow_up_at timestamptz,
  created_by uuid NOT NULL,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT leads_status_check CHECK (status IN ('new','contacted','qualified','unqualified','converted')),
  CONSTRAINT leads_source_check CHECK (source IN ('website','landing_page','referral','manual','import','unknown')),
  CONSTRAINT leads_name_check CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  CONSTRAINT leads_contact_check CHECK (
    coalesce(btrim(email),'') <> '' OR coalesce(btrim(phone),'') <> '' OR coalesce(btrim(inquiry),'') <> ''
  )
);
GRANT SELECT ON public.leads TO authenticated;
GRANT ALL ON public.leads TO service_role;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lead viewers can see workspace leads" ON public.leads FOR SELECT TO authenticated
  USING (public.has_permission(workspace_id, auth.uid(), 'leads.view'));
CREATE INDEX leads_ws_created_idx ON public.leads (workspace_id, created_at DESC);
CREATE INDEX leads_ws_status_idx ON public.leads (workspace_id, status);
CREATE INDEX leads_ws_assigned_idx ON public.leads (workspace_id, assigned_to);
CREATE INDEX leads_ws_followup_idx ON public.leads (workspace_id, next_follow_up_at);

CREATE TABLE public.lead_follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  note text NOT NULL,
  next_follow_up_at timestamptz,
  created_by uuid NOT NULL,
  created_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lead_follow_ups_note_check CHECK (length(btrim(note)) BETWEEN 1 AND 1000)
);
GRANT SELECT ON public.lead_follow_ups TO authenticated;
GRANT ALL ON public.lead_follow_ups TO service_role;
ALTER TABLE public.lead_follow_ups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lead viewers can see follow-ups" ON public.lead_follow_ups FOR SELECT TO authenticated
  USING (public.has_permission(workspace_id, auth.uid(), 'leads.view'));
CREATE INDEX lead_follow_ups_lead_idx ON public.lead_follow_ups (lead_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.can_edit_lead(_lead_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.leads l
    WHERE l.id = _lead_id
      AND public.has_permission(l.workspace_id, _user_id, 'leads.edit')
      AND (public.has_permission(l.workspace_id, _user_id, 'leads.assign')
           OR l.assigned_to = _user_id OR l.created_by = _user_id)
  )
$$;

CREATE OR REPLACE FUNCTION public.can_follow_up_lead(_lead_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.leads l
    WHERE l.id = _lead_id
      AND public.has_permission(l.workspace_id, _user_id, 'leads.followup')
      AND (NOT public.has_permission(l.workspace_id, _user_id, 'leads.edit')
           OR public.can_edit_lead(l.id, _user_id))
  )
$$;

CREATE OR REPLACE FUNCTION public.assert_lead_assignee(_workspace_id uuid, _user_id uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _user_id IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.workspace_members
                 WHERE workspace_id = _workspace_id AND user_id = _user_id AND status = 'active') THEN
    RAISE EXCEPTION 'Assignee must be an active member of this workspace' USING ERRCODE = '22023';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.create_lead(
  _workspace_id uuid, _name text, _email text, _phone text, _company_name text, _inquiry text,
  _notes text, _status text, _source text, _source_detail text, _assigned_to uuid,
  _next_follow_up_at timestamptz, _follow_up_note text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _id uuid; _author text;
BEGIN
  IF _uid IS NULL OR NOT public.has_permission(_workspace_id, _uid, 'leads.edit') THEN
    RAISE EXCEPTION 'You do not have permission to add leads' USING ERRCODE = '42501';
  END IF;
  IF _assigned_to IS NOT NULL AND NOT public.has_permission(_workspace_id, _uid, 'leads.assign') THEN
    RAISE EXCEPTION 'You do not have permission to assign leads' USING ERRCODE = '42501';
  END IF;
  PERFORM public.assert_lead_assignee(_workspace_id, _assigned_to);
  INSERT INTO public.leads (workspace_id, name, email, phone, company_name, inquiry, notes, status, source,
    source_detail, assigned_to, next_follow_up_at, created_by, updated_by)
  VALUES (_workspace_id, btrim(_name), nullif(btrim(_email),''), nullif(btrim(_phone),''),
    nullif(btrim(_company_name),''), nullif(btrim(_inquiry),''), nullif(btrim(_notes),''),
    coalesce(_status,'new'), coalesce(_source,'manual'), nullif(btrim(_source_detail),''),
    _assigned_to, _next_follow_up_at, _uid, _uid)
  RETURNING id INTO _id;
  IF coalesce(btrim(_follow_up_note),'') <> '' THEN
    SELECT coalesce(nullif(full_name,''), email) INTO _author FROM public.workspace_members
      WHERE workspace_id = _workspace_id AND user_id = _uid;
    INSERT INTO public.lead_follow_ups (lead_id, workspace_id, note, next_follow_up_at, created_by, created_by_name)
    VALUES (_id, _workspace_id, btrim(_follow_up_note), _next_follow_up_at, _uid, coalesce(_author,''));
  END IF;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.update_lead(_lead_id uuid, _changes jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT public.can_edit_lead(_lead_id, _uid) THEN
    RAISE EXCEPTION 'You do not have permission to edit this lead' USING ERRCODE = '42501';
  END IF;
  UPDATE public.leads SET
    name = CASE WHEN _changes ? 'name' THEN btrim(_changes->>'name') ELSE name END,
    email = CASE WHEN _changes ? 'email' THEN nullif(btrim(_changes->>'email'),'') ELSE email END,
    phone = CASE WHEN _changes ? 'phone' THEN nullif(btrim(_changes->>'phone'),'') ELSE phone END,
    company_name = CASE WHEN _changes ? 'company_name' THEN nullif(btrim(_changes->>'company_name'),'') ELSE company_name END,
    inquiry = CASE WHEN _changes ? 'inquiry' THEN nullif(btrim(_changes->>'inquiry'),'') ELSE inquiry END,
    notes = CASE WHEN _changes ? 'notes' THEN nullif(btrim(_changes->>'notes'),'') ELSE notes END,
    status = CASE WHEN _changes ? 'status' THEN _changes->>'status' ELSE status END,
    source = CASE WHEN _changes ? 'source' THEN _changes->>'source' ELSE source END,
    source_detail = CASE WHEN _changes ? 'source_detail' THEN nullif(btrim(_changes->>'source_detail'),'') ELSE source_detail END,
    next_follow_up_at = CASE WHEN _changes ? 'next_follow_up_at' THEN (_changes->>'next_follow_up_at')::timestamptz ELSE next_follow_up_at END,
    updated_by = _uid,
    updated_at = now()
  WHERE id = _lead_id;
END $$;

CREATE OR REPLACE FUNCTION public.assign_lead(_lead_id uuid, _assigned_to uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _ws uuid;
BEGIN
  SELECT workspace_id INTO _ws FROM public.leads WHERE id = _lead_id;
  IF _ws IS NULL OR _uid IS NULL OR NOT public.has_permission(_ws, _uid, 'leads.assign') THEN
    RAISE EXCEPTION 'You do not have permission to assign this lead' USING ERRCODE = '42501';
  END IF;
  PERFORM public.assert_lead_assignee(_ws, _assigned_to);
  UPDATE public.leads SET assigned_to = _assigned_to, updated_by = _uid, updated_at = now() WHERE id = _lead_id;
END $$;

CREATE OR REPLACE FUNCTION public.add_lead_follow_up(_lead_id uuid, _note text, _next_follow_up_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _ws uuid; _author text; _id uuid;
BEGIN
  IF _uid IS NULL OR NOT public.can_follow_up_lead(_lead_id, _uid) THEN
    RAISE EXCEPTION 'You do not have permission to add follow-ups to this lead' USING ERRCODE = '42501';
  END IF;
  SELECT workspace_id INTO _ws FROM public.leads WHERE id = _lead_id;
  SELECT coalesce(nullif(full_name,''), email) INTO _author FROM public.workspace_members
    WHERE workspace_id = _ws AND user_id = _uid;
  INSERT INTO public.lead_follow_ups (lead_id, workspace_id, note, next_follow_up_at, created_by, created_by_name)
  VALUES (_lead_id, _ws, btrim(_note), _next_follow_up_at, _uid, coalesce(_author,''))
  RETURNING id INTO _id;
  UPDATE public.leads SET next_follow_up_at = _next_follow_up_at, updated_by = _uid, updated_at = now()
    WHERE id = _lead_id;
  RETURN _id;
END $$;

REVOKE EXECUTE ON FUNCTION public.create_lead(uuid,text,text,text,text,text,text,text,text,text,uuid,timestamptz,text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_lead(uuid,jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.assign_lead(uuid,uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.add_lead_follow_up(uuid,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_lead(uuid,text,text,text,text,text,text,text,text,text,uuid,timestamptz,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_lead(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_lead(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_lead_follow_up(uuid,text,timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_lead(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_follow_up_lead(uuid,uuid) TO authenticated;