-- Additive migration for Phase 6/8 Role-Change & Veterinarian Onboarding Requests
CREATE TABLE IF NOT EXISTS public.role_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  firebase_uid text NOT NULL,
  "current_role" public.user_role NOT NULL,
  requested_role public.user_role NOT NULL DEFAULT 'veterinarian',
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  qualification text,
  specialization text NOT NULL,
  years_experience integer NOT NULL DEFAULT 0,
  license_number text NOT NULL,
  clinic_name text NOT NULL,
  clinic_address text,
  city text,
  bio text,
  status text NOT NULL DEFAULT 'pending',
  review_notes text,
  reviewed_by_admin_uid text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS role_change_requests_user_idx ON public.role_change_requests (user_id);
CREATE INDEX IF NOT EXISTS role_change_requests_status_idx ON public.role_change_requests (status);
