CREATE OR REPLACE FUNCTION public.lead_assignees(_workspace_id uuid)
RETURNS TABLE(user_id uuid, full_name text, email text, role text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.user_id, coalesce(nullif(m.full_name,''), m.email), m.email, m.role, m.status
  FROM public.workspace_members m
  WHERE m.workspace_id = _workspace_id
    AND public.has_permission(_workspace_id, auth.uid(), 'leads.view')
  ORDER BY 2
$$;
REVOKE EXECUTE ON FUNCTION public.lead_assignees(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lead_assignees(uuid) TO authenticated;