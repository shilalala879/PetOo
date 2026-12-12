-- PetOo Phase 6: Veterinarian Portal
-- Supabase PostgreSQL Migration: Onboarding, Verification, Patient Consent,
-- Appointments, Consultations, Append-Only Clinical Notes, Prescriptions,
-- Vet-Owner Messaging, Reviews & Audit Trail.
-- Preserves all Phase 1–5 tables, columns, and data.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. veterinarian_profiles (complete onboarding & public verified practitioner profile)
CREATE TABLE IF NOT EXISTS public.veterinarian_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  veterinarian_id uuid UNIQUE REFERENCES public.veterinarians(id) ON DELETE SET NULL,
  firebase_uid text NOT NULL UNIQUE,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  qualification text,
  specialization text NOT NULL DEFAULT 'General Companion Medicine',
  years_experience integer NOT NULL DEFAULT 0 CHECK (years_experience >= 0 AND years_experience <= 80),
  license_number text,
  clinic_name text,
  clinic_address text,
  city text,
  profile_photo_path text,
  bio text,
  consultation_fee_cents integer CHECK (consultation_fee_cents IS NULL OR consultation_fee_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  supported_categories jsonb NOT NULL DEFAULT '["Dogs","Cats","Birds","Fish & Aquatic","Rabbits","Hamsters","Other Small Mammals","Reptiles","Other Companion Animals"]'::jsonb,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  rejection_reason text,
  verified_by_admin_uid text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vet_profiles_status_idx ON public.veterinarian_profiles (verification_status);
CREATE INDEX IF NOT EXISTS vet_profiles_city_idx ON public.veterinarian_profiles (city);
CREATE INDEX IF NOT EXISTS vet_profiles_spec_idx ON public.veterinarian_profiles (specialization);

-- 2. veterinarian_documents (qualification docs, license docs, profile photos in private Supabase Storage)
CREATE TABLE IF NOT EXISTS public.veterinarian_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  document_category text NOT NULL CHECK (document_category IN ('qualification', 'license', 'profile_photo', 'other')),
  document_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vet_documents_profile_idx ON public.veterinarian_documents (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS vet_documents_uid_idx ON public.veterinarian_documents (owner_firebase_uid);

-- 3. veterinarian_availability (weekly schedules and date-specific clinic availability)
CREATE TABLE IF NOT EXISTS public.veterinarian_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  day_of_week integer CHECK (day_of_week IS NULL OR (day_of_week >= 0 AND day_of_week <= 6)),
  specific_date date,
  start_time time NOT NULL,
  end_time time NOT NULL,
  slot_duration_minutes integer NOT NULL DEFAULT 30 CHECK (slot_duration_minutes >= 10 AND slot_duration_minutes <= 180),
  timezone text NOT NULL DEFAULT 'UTC',
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS vet_availability_profile_idx ON public.veterinarian_availability (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS vet_availability_day_idx ON public.veterinarian_availability (day_of_week, specific_date);

-- 4. Upgrade Phase 1 appointments table safely to support Phase 6 scheduling, status transitions & conflict prevention
ALTER TABLE public.appointments
  ALTER COLUMN veterinarian_id DROP NOT NULL;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS veterinarian_profile_id uuid REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS owner_firebase_uid text,
  ADD COLUMN IF NOT EXISTS vet_firebase_uid text,
  ADD COLUMN IF NOT EXISTS appointment_date date,
  ADD COLUMN IF NOT EXISTS start_time time,
  ADD COLUMN IF NOT EXISTS end_time time,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS owner_notes text,
  ADD COLUMN IF NOT EXISTS vet_notes text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS follow_up_recommended_date date;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'appointments'
      AND column_name = 'status'
      AND udt_name = 'appointment_status'
  ) THEN
    ALTER TABLE public.appointments
      ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE public.appointments
      ALTER COLUMN status TYPE text USING (
        CASE
          WHEN status::text = 'scheduled' THEN 'pending'
          ELSE status::text
        END
      );
  END IF;
END $$;

ALTER TABLE public.appointments
  ALTER COLUMN status SET DEFAULT 'pending';

ALTER TABLE public.appointments
  DROP CONSTRAINT IF EXISTS appointments_status_check;

ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_status_check
  CHECK (status IN ('pending', 'confirmed', 'rescheduled', 'completed', 'cancelled', 'rejected'));

CREATE INDEX IF NOT EXISTS appointments_vet_profile_idx ON public.appointments (veterinarian_profile_id, appointment_date);
CREATE INDEX IF NOT EXISTS appointments_owner_uid_idx ON public.appointments (owner_firebase_uid, scheduled_at);
CREATE INDEX IF NOT EXISTS appointments_vet_uid_idx ON public.appointments (vet_firebase_uid, status);

-- 5. veterinarian_patient_access (explicit owner consent + appointment-scoped authorization)
CREATE TABLE IF NOT EXISTS public.veterinarian_patient_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  access_scope text NOT NULL DEFAULT 'full_history' CHECK (access_scope IN ('full_history', 'appointment_limited')),
  granted_via text NOT NULL DEFAULT 'owner_explicit' CHECK (granted_via IN ('owner_explicit', 'appointment')),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pet_id, veterinarian_profile_id)
);

CREATE INDEX IF NOT EXISTS vet_patient_access_pet_idx ON public.veterinarian_patient_access (pet_id, is_active);
CREATE INDEX IF NOT EXISTS vet_patient_access_vet_idx ON public.veterinarian_patient_access (veterinarian_profile_id, is_active);
CREATE INDEX IF NOT EXISTS vet_patient_access_owner_idx ON public.veterinarian_patient_access (owner_firebase_uid);

-- 6. consultations (verified veterinarian clinical visits & treatment plans)
CREATE TABLE IF NOT EXISTS public.consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  consultation_date date NOT NULL,
  symptoms_reported text,
  clinical_observations text NOT NULL,
  examination_notes text,
  diagnosis text NOT NULL,
  treatment_plan text NOT NULL,
  follow_up_recommendations text,
  follow_up_date date,
  attached_documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  shared_with_owner boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS consultations_pet_idx ON public.consultations (pet_id, consultation_date DESC);
CREATE INDEX IF NOT EXISTS consultations_vet_idx ON public.consultations (veterinarian_profile_id, consultation_date DESC);
CREATE INDEX IF NOT EXISTS consultations_owner_idx ON public.consultations (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS consultations_followup_idx ON public.consultations (follow_up_date);

-- 7. consultation_notes (append-only clinical addenda; preserves historical record immutability)
CREATE TABLE IF NOT EXISTS public.consultation_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id uuid NOT NULL REFERENCES public.consultations(id) ON DELETE CASCADE,
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  author_firebase_uid text NOT NULL,
  note_type text NOT NULL DEFAULT 'clinical_addendum' CHECK (note_type IN ('clinical_addendum', 'follow_up_note', 'owner_clarification')),
  note_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS consultation_notes_consultation_idx ON public.consultation_notes (consultation_id, created_at ASC);

-- 8. prescriptions (explicitly entered by verified veterinarians; shared safely with owners)
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  medication_name text NOT NULL,
  dosage text NOT NULL,
  frequency text NOT NULL,
  duration text NOT NULL,
  special_instructions text,
  document_storage_path text,
  document_name text,
  document_mime_type text,
  shared_with_owner boolean NOT NULL DEFAULT true,
  prescribed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prescriptions_pet_idx ON public.prescriptions (pet_id, prescribed_at DESC);
CREATE INDEX IF NOT EXISTS prescriptions_vet_idx ON public.prescriptions (veterinarian_profile_id, prescribed_at DESC);
CREATE INDEX IF NOT EXISTS prescriptions_owner_idx ON public.prescriptions (owner_firebase_uid);

-- 9. pet_weight_history (longitudinal weight tracking with clear owner vs vet provenance)
CREATE TABLE IF NOT EXISTS public.pet_weight_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  recorded_by_firebase_uid text NOT NULL,
  recorded_by_role text NOT NULL CHECK (recorded_by_role IN ('pet_owner', 'veterinarian')),
  weight_label text NOT NULL,
  weight_kg numeric(8, 3),
  notes text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pet_weight_history_pet_idx ON public.pet_weight_history (pet_id, recorded_at DESC);

-- 10. veterinarian_reviews (strictly one review per completed appointment; vet can reply only)
CREATE TABLE IF NOT EXISTS public.veterinarian_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL UNIQUE REFERENCES public.appointments(id) ON DELETE CASCADE,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review_text text,
  vet_response text,
  vet_responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vet_reviews_profile_idx ON public.veterinarian_reviews (veterinarian_profile_id, created_at DESC);

-- 11. chat_conversations & chat_messages (direct veterinarian-owner messaging)
CREATE TABLE IF NOT EXISTS public.chat_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_firebase_uid, veterinarian_profile_id)
);

CREATE INDEX IF NOT EXISTS chat_conv_owner_idx ON public.chat_conversations (owner_firebase_uid, last_message_at DESC);
CREATE INDEX IF NOT EXISTS chat_conv_vet_idx ON public.chat_conversations (vet_firebase_uid, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  sender_firebase_uid text NOT NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('pet_owner', 'veterinarian')),
  message_text text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_messages_conv_idx ON public.chat_messages (conversation_id, created_at ASC);

-- 12. medical_record_audit_logs (append-only audit trail for clinical records & patient consent)
CREATE TABLE IF NOT EXISTS public.medical_record_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_firebase_uid text NOT NULL,
  actor_role text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  action text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_audit_pet_idx ON public.medical_record_audit_logs (pet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS medical_audit_actor_idx ON public.medical_record_audit_logs (actor_firebase_uid, created_at DESC);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS vet_profiles_updated_at ON public.veterinarian_profiles;
CREATE TRIGGER vet_profiles_updated_at
  BEFORE UPDATE ON public.veterinarian_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS vet_availability_updated_at ON public.veterinarian_availability;
CREATE TRIGGER vet_availability_updated_at
  BEFORE UPDATE ON public.veterinarian_availability
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS vet_patient_access_updated_at ON public.veterinarian_patient_access;
CREATE TRIGGER vet_patient_access_updated_at
  BEFORE UPDATE ON public.veterinarian_patient_access
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS consultations_updated_at ON public.consultations;
CREATE TRIGGER consultations_updated_at
  BEFORE UPDATE ON public.consultations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS vet_reviews_updated_at ON public.veterinarian_reviews;
CREATE TRIGGER vet_reviews_updated_at
  BEFORE UPDATE ON public.veterinarian_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS chat_conversations_updated_at ON public.chat_conversations;
CREATE TRIGGER chat_conversations_updated_at
  BEFORE UPDATE ON public.chat_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable Row Level Security (RLS) on all Phase 6 tables
ALTER TABLE public.veterinarian_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veterinarian_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veterinarian_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veterinarian_patient_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_weight_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.veterinarian_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_record_audit_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies (mapped cleanly via Firebase UID in auth.jwt() ->> 'sub')
DROP POLICY IF EXISTS "vet_profiles_select" ON public.veterinarian_profiles;
CREATE POLICY "vet_profiles_select" ON public.veterinarian_profiles
  FOR SELECT USING (verification_status = 'verified' OR firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "vet_profiles_manage_own" ON public.veterinarian_profiles;
CREATE POLICY "vet_profiles_manage_own" ON public.veterinarian_profiles
  FOR ALL USING (firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "vet_documents_own" ON public.veterinarian_documents;
CREATE POLICY "vet_documents_own" ON public.veterinarian_documents
  FOR ALL USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "vet_availability_select_verified_or_own" ON public.veterinarian_availability;
CREATE POLICY "vet_availability_select_verified_or_own" ON public.veterinarian_availability
  FOR SELECT USING (
    vet_firebase_uid = (auth.jwt() ->> 'sub')
    OR EXISTS (
      SELECT 1 FROM public.veterinarian_profiles vp
      WHERE vp.id = veterinarian_profile_id AND vp.verification_status = 'verified'
    )
  );

DROP POLICY IF EXISTS "vet_availability_manage_own" ON public.veterinarian_availability;
CREATE POLICY "vet_availability_manage_own" ON public.veterinarian_availability
  FOR ALL USING (vet_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (vet_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "vet_patient_access_participants" ON public.veterinarian_patient_access;
CREATE POLICY "vet_patient_access_participants" ON public.veterinarian_patient_access
  FOR SELECT USING (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    OR vet_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "vet_patient_access_owner_manage" ON public.veterinarian_patient_access;
CREATE POLICY "vet_patient_access_owner_manage" ON public.veterinarian_patient_access
  FOR ALL USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "appointments_participants" ON public.appointments;
CREATE POLICY "appointments_participants" ON public.appointments
  FOR ALL USING (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    OR vet_firebase_uid = (auth.jwt() ->> 'sub')
  )
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    OR vet_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "consultations_participants" ON public.consultations;
CREATE POLICY "consultations_participants" ON public.consultations
  FOR SELECT USING (
    (shared_with_owner = true AND owner_firebase_uid = (auth.jwt() ->> 'sub'))
    OR vet_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "consultation_notes_participants" ON public.consultation_notes;
CREATE POLICY "consultation_notes_participants" ON public.consultation_notes
  FOR SELECT USING (
    author_firebase_uid = (auth.jwt() ->> 'sub')
    OR EXISTS (
      SELECT 1 FROM public.consultations c
      WHERE c.id = consultation_id
        AND (c.vet_firebase_uid = (auth.jwt() ->> 'sub') OR (c.shared_with_owner = true AND c.owner_firebase_uid = (auth.jwt() ->> 'sub')))
    )
  );

DROP POLICY IF EXISTS "prescriptions_participants" ON public.prescriptions;
CREATE POLICY "prescriptions_participants" ON public.prescriptions
  FOR SELECT USING (
    (shared_with_owner = true AND owner_firebase_uid = (auth.jwt() ->> 'sub'))
    OR vet_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "pet_weight_history_select" ON public.pet_weight_history;
CREATE POLICY "pet_weight_history_select" ON public.pet_weight_history
  FOR SELECT USING (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    OR EXISTS (
      SELECT 1 FROM public.veterinarian_patient_access a
      WHERE a.pet_id = pet_weight_history.pet_id
        AND a.vet_firebase_uid = (auth.jwt() ->> 'sub')
        AND a.is_active = true
    )
  );

DROP POLICY IF EXISTS "vet_reviews_public_select" ON public.veterinarian_reviews;
CREATE POLICY "vet_reviews_public_select" ON public.veterinarian_reviews
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "chat_conversations_participants" ON public.chat_conversations;
CREATE POLICY "chat_conversations_participants" ON public.chat_conversations
  FOR ALL USING (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    OR vet_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "chat_messages_participants" ON public.chat_messages;
CREATE POLICY "chat_messages_participants" ON public.chat_messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.chat_conversations c
      WHERE c.id = conversation_id
        AND (c.owner_firebase_uid = (auth.jwt() ->> 'sub') OR c.vet_firebase_uid = (auth.jwt() ->> 'sub'))
    )
  );

DROP POLICY IF EXISTS "medical_audit_participants" ON public.medical_record_audit_logs;
CREATE POLICY "medical_audit_participants" ON public.medical_record_audit_logs
  FOR SELECT USING (actor_firebase_uid = (auth.jwt() ->> 'sub'));
