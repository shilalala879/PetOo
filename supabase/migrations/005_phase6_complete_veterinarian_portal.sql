-- PetOo Phase 6 Completion: Veterinarian Portal Enhancements
-- Strictly additive, idempotent, non-destructive migration preserving all existing data.

-- 1. Support 'requires_info' verification status and additive fields on veterinarian_profiles
ALTER TABLE public.veterinarian_profiles
  ADD COLUMN IF NOT EXISTS info_requested_reason text,
  ADD COLUMN IF NOT EXISTS reverification_required boolean NOT NULL DEFAULT false;

DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT c.conname INTO constraint_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'veterinarian_profiles'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%verification_status%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.veterinarian_profiles DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE public.veterinarian_profiles
  DROP CONSTRAINT IF EXISTS veterinarian_profiles_verification_status_check;

ALTER TABLE public.veterinarian_profiles
  ADD CONSTRAINT veterinarian_profiles_verification_status_check
  CHECK (verification_status IN ('pending', 'verified', 'rejected', 'requires_info'));

-- 2. Add holiday/leave block reason on veterinarian_availability
ALTER TABLE public.veterinarian_availability
  ADD COLUMN IF NOT EXISTS block_reason text;

-- 3. Add reschedule_reason on appointments
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS reschedule_reason text;

-- 4. Link vaccinations to veterinarian_profiles & consultations safely without altering Phase 1-4 columns
ALTER TABLE public.vaccinations
  ADD COLUMN IF NOT EXISTS veterinarian_profile_id uuid REFERENCES public.veterinarian_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS vaccinations_vet_profile_idx ON public.vaccinations (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS vaccinations_consultation_idx ON public.vaccinations (consultation_id);

-- 5. Index medical_record_audit_logs by entity for admin verification history & record audits
CREATE INDEX IF NOT EXISTS medical_audit_entity_idx
  ON public.medical_record_audit_logs (entity_type, entity_id, created_at DESC);
