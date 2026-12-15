-- Add multi-role support via backend-authoritative approved_roles array
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS approved_roles jsonb NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.users
SET approved_roles = jsonb_build_array(role::text)
WHERE approved_roles IS NULL OR jsonb_array_length(approved_roles) = 0;

UPDATE public.users u
SET approved_roles = COALESCE(
  (
    SELECT jsonb_agg(DISTINCT elem.role_name)
    FROM (
      SELECT jsonb_array_elements_text(u.approved_roles) AS role_name
      UNION
      SELECT rcr."current_role"::text AS role_name
      FROM public.role_change_requests rcr
      WHERE rcr.user_id = u.id AND rcr.status = 'approved'
      UNION
      SELECT rcr.requested_role::text AS role_name
      FROM public.role_change_requests rcr
      WHERE rcr.user_id = u.id AND rcr.status = 'approved'
    ) AS elem
    WHERE elem.role_name <> 'admin' OR u.role::text = 'admin'
  ),
  u.approved_roles
)
WHERE EXISTS (
  SELECT 1
  FROM public.role_change_requests rcr
  WHERE rcr.user_id = u.id AND rcr.status = 'approved'
);
