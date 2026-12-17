import { createPool, isMockDbActive } from './index.ts';

let schemaEnsured = false;
let ensurePromise: Promise<void> | null = null;
let lastSchemaError: string | null = null;

const SCHEMA_BOOTSTRAP_SQL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('pet_owner', 'veterinarian', 'business_owner', 'admin');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_status') THEN
    CREATE TYPE public.account_status AS ENUM ('active', 'pending_verification', 'suspended');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'verification_status') THEN
    CREATE TYPE public.verification_status AS ENUM ('pending', 'verified', 'rejected');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'appointment_status') THEN
    CREATE TYPE public.appointment_status AS ENUM ('scheduled', 'confirmed', 'completed', 'cancelled');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'booking_status') THEN
    CREATE TYPE public.booking_status AS ENUM ('pending', 'confirmed', 'completed', 'cancelled');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid text NOT NULL UNIQUE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT 'PetOo Member',
  phone text,
  avatar_url text,
  role public.user_role NOT NULL DEFAULT 'pet_owner',
  email_verified boolean NOT NULL DEFAULT false,
  account_status public.account_status NOT NULL DEFAULT 'active',
  preferred_locale text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS users_email_idx ON public.users (email);
CREATE INDEX IF NOT EXISTS users_role_idx ON public.users (role);

CREATE TABLE IF NOT EXISTS public.species (
  id serial PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  care_domain text NOT NULL,
  description text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  metadata_schema jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS species_active_idx ON public.species (is_active);

CREATE TABLE IF NOT EXISTS public.clinics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  city text,
  phone text,
  email text,
  website text,
  license_number text,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS google_place_id text,
  ADD COLUMN IF NOT EXISTS geocoded_at timestamptz,
  ADD COLUMN IF NOT EXISTS geocode_source text;

CREATE TABLE IF NOT EXISTS public.storage_objects (
  storage_path text PRIMARY KEY,
  owner_firebase_uid text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL,
  data_base64 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contact_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL,
  role_interest text NOT NULL DEFAULT 'pet_owner',
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pet_species (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  species_name text NOT NULL,
  default_breeds jsonb NOT NULL DEFAULT '[]'::jsonb,
  care_hints jsonb NOT NULL DEFAULT '{"supportsMicrochip": true, "supportsSterilization": true, "weightUnit": "kg", "activityLabel": "Activity Level"}'::jsonb,
  is_custom boolean NOT NULL DEFAULT false,
  created_by_firebase_uid text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pet_species_category_idx ON public.pet_species (category);
CREATE INDEX IF NOT EXISTS pet_species_active_idx ON public.pet_species (is_active);

CREATE TABLE IF NOT EXISTS public.care_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  species_category text NOT NULL,
  species_name text NOT NULL,
  task_type text NOT NULL,
  title text NOT NULL,
  description text,
  default_priority text NOT NULL DEFAULT 'Medium',
  suggested_frequency text,
  is_custom boolean NOT NULL DEFAULT false,
  owner_firebase_uid text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS care_templates_category_idx ON public.care_templates (species_category);
CREATE INDEX IF NOT EXISTS care_templates_owner_uid_idx ON public.care_templates (owner_firebase_uid);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id serial PRIMARY KEY,
  setting_key text NOT NULL UNIQUE,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  description text,
  updated_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.veterinarians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  clinic_id uuid REFERENCES public.clinics(id) ON DELETE SET NULL,
  license_number text,
  specialization text DEFAULT 'General Companion Medicine',
  years_experience integer DEFAULT 0,
  bio text,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vets_verification_idx ON public.veterinarians (verification_status);

CREATE TABLE IF NOT EXISTS public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  business_type text NOT NULL DEFAULT 'Pet Care & Grooming',
  description text,
  address text,
  city text,
  phone text,
  email text,
  website text,
  registration_number text,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS businesses_owner_idx ON public.businesses (owner_id);
CREATE INDEX IF NOT EXISTS businesses_verification_idx ON public.businesses (verification_status);

CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  description text,
  duration_minutes integer NOT NULL DEFAULT 60,
  price_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  supported_species_slugs jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS services_business_idx ON public.services (business_id);

CREATE TABLE IF NOT EXISTS public.pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  species_id integer REFERENCES public.species(id) ON DELETE SET NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Dogs',
  species text NOT NULL DEFAULT 'Dog',
  breed text,
  gender text,
  sex text,
  date_of_birth text,
  birth_date text,
  approximate_age text,
  color text,
  weight text,
  weight_kg numeric(6, 2),
  microchip_id text,
  acquisition_type text,
  acquisition_date text,
  previous_owner_info text,
  food_preferences text,
  dietary_restrictions text,
  allergies text,
  special_care_requirements text,
  activity_level text,
  description text,
  sterilization_status text,
  emergency_contact text,
  pet_status text NOT NULL DEFAULT 'Active',
  photo_url text,
  care_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pets ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.pets ADD COLUMN IF NOT EXISTS species_id integer REFERENCES public.species(id) ON DELETE SET NULL;
ALTER TABLE public.pets ADD COLUMN IF NOT EXISTS sex text;
ALTER TABLE public.pets ADD COLUMN IF NOT EXISTS birth_date text;
ALTER TABLE public.pets ADD COLUMN IF NOT EXISTS weight_kg numeric(6, 2);
ALTER TABLE public.pets ADD COLUMN IF NOT EXISTS photo_url text;
ALTER TABLE public.pets ADD COLUMN IF NOT EXISTS care_notes text;
CREATE INDEX IF NOT EXISTS pets_owner_idx ON public.pets (owner_id);
CREATE INDEX IF NOT EXISTS pets_owner_uid_idx ON public.pets (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS pets_category_idx ON public.pets (category);
CREATE INDEX IF NOT EXISTS pets_species_idx ON public.pets (species_id);

CREATE TABLE IF NOT EXISTS public.pet_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pet_photos_pet_idx ON public.pet_photos (pet_id);
CREATE INDEX IF NOT EXISTS pet_photos_owner_uid_idx ON public.pet_photos (owner_firebase_uid);

CREATE TABLE IF NOT EXISTS public.pet_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  document_name text NOT NULL,
  document_type text NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pet_documents_pet_idx ON public.pet_documents (pet_id);
CREATE INDEX IF NOT EXISTS pet_documents_owner_uid_idx ON public.pet_documents (owner_firebase_uid);

CREATE TABLE IF NOT EXISTS public.pet_health_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  recorded_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  veterinarian_id uuid REFERENCES public.veterinarians(id) ON DELETE SET NULL,
  record_type text NOT NULL,
  title text NOT NULL,
  diagnosis text,
  treatment_notes text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS health_records_pet_idx ON public.pet_health_records (pet_id);

CREATE TABLE IF NOT EXISTS public.vaccinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  administered_by_vet_id uuid REFERENCES public.veterinarians(id) ON DELETE SET NULL,
  veterinarian_profile_id uuid,
  consultation_id uuid,
  vaccine_name text NOT NULL,
  batch_number text,
  administered_date text NOT NULL,
  next_due_date text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vaccinations ADD COLUMN IF NOT EXISTS veterinarian_profile_id uuid;
ALTER TABLE public.vaccinations ADD COLUMN IF NOT EXISTS consultation_id uuid;
CREATE INDEX IF NOT EXISTS vaccinations_pet_idx ON public.vaccinations (pet_id);
CREATE INDEX IF NOT EXISTS vaccinations_vet_profile_idx ON public.vaccinations (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS vaccinations_consultation_idx ON public.vaccinations (consultation_id);

CREATE TABLE IF NOT EXISTS public.care_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  task_title text,
  task_type text NOT NULL,
  title text NOT NULL,
  description text,
  scheduled_time time,
  priority text NOT NULL DEFAULT 'Medium',
  frequency text,
  repeat_frequency text NOT NULL,
  repeat_rule jsonb NOT NULL DEFAULT '{}'::jsonb,
  start_date date NOT NULL,
  end_date date,
  next_due_at timestamptz,
  timezone text NOT NULL DEFAULT 'UTC',
  is_active boolean NOT NULL DEFAULT true,
  is_completed boolean NOT NULL DEFAULT false,
  reminder_enabled boolean NOT NULL DEFAULT false,
  reminder_minutes_before integer NOT NULL DEFAULT 30,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.care_schedules ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE public.care_schedules ADD COLUMN IF NOT EXISTS task_title text;
ALTER TABLE public.care_schedules ADD COLUMN IF NOT EXISTS frequency text;
ALTER TABLE public.care_schedules ADD COLUMN IF NOT EXISTS next_due_at timestamptz;
ALTER TABLE public.care_schedules ADD COLUMN IF NOT EXISTS is_completed boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS care_schedules_owner_idx ON public.care_schedules (owner_id);
CREATE INDEX IF NOT EXISTS care_schedules_owner_uid_idx ON public.care_schedules (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS care_schedules_pet_idx ON public.care_schedules (pet_id);
CREATE INDEX IF NOT EXISTS care_schedules_active_idx ON public.care_schedules (is_active);

CREATE TABLE IF NOT EXISTS public.care_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  title text NOT NULL,
  description text,
  task_type text NOT NULL,
  scheduled_date date NOT NULL,
  scheduled_time time,
  timezone text NOT NULL DEFAULT 'UTC',
  priority text NOT NULL DEFAULT 'Medium',
  status text NOT NULL DEFAULT 'pending',
  schedule_id uuid REFERENCES public.care_schedules(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS care_tasks_owner_uid_idx ON public.care_tasks (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS care_tasks_pet_idx ON public.care_tasks (pet_id);
CREATE INDEX IF NOT EXISTS care_tasks_date_idx ON public.care_tasks (scheduled_date);
CREATE INDEX IF NOT EXISTS care_tasks_status_idx ON public.care_tasks (status);
CREATE UNIQUE INDEX IF NOT EXISTS care_tasks_schedule_date_uidx ON public.care_tasks (schedule_id, scheduled_date);

CREATE TABLE IF NOT EXISTS public.care_task_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.care_tasks(id) ON DELETE CASCADE,
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  notes text
);
CREATE INDEX IF NOT EXISTS care_task_completions_owner_uid_idx ON public.care_task_completions (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS care_task_completions_pet_idx ON public.care_task_completions (pet_id);
CREATE INDEX IF NOT EXISTS care_task_completions_task_idx ON public.care_task_completions (task_id);
CREATE INDEX IF NOT EXISTS care_task_completions_completed_at_idx ON public.care_task_completions (completed_at);

CREATE TABLE IF NOT EXISTS public.care_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.care_tasks(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  reminder_time timestamptz NOT NULL,
  notification_enabled boolean NOT NULL DEFAULT true,
  reminder_status text NOT NULL DEFAULT 'pending',
  channel text NOT NULL DEFAULT 'in_app',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS care_reminders_owner_uid_idx ON public.care_reminders (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS care_reminders_task_idx ON public.care_reminders (task_id);
CREATE INDEX IF NOT EXISTS care_reminders_time_idx ON public.care_reminders (reminder_time);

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
  years_experience integer NOT NULL DEFAULT 0,
  license_number text,
  clinic_name text,
  clinic_address text,
  city text,
  profile_photo_path text,
  bio text,
  consultation_fee_cents integer,
  currency text NOT NULL DEFAULT 'USD',
  supported_categories jsonb NOT NULL DEFAULT '["Dogs","Cats","Birds","Fish & Aquatic","Rabbits","Hamsters","Other Small Mammals","Reptiles","Other Companion Animals"]'::jsonb,
  verification_status text NOT NULL DEFAULT 'pending',
  rejection_reason text,
  info_requested_reason text,
  reverification_required boolean NOT NULL DEFAULT false,
  verified_by_admin_uid text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.veterinarian_profiles ADD COLUMN IF NOT EXISTS info_requested_reason text;
ALTER TABLE public.veterinarian_profiles ADD COLUMN IF NOT EXISTS reverification_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.veterinarian_profiles
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS google_place_id text,
  ADD COLUMN IF NOT EXISTS geocoded_at timestamptz,
  ADD COLUMN IF NOT EXISTS geocode_source text;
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
ALTER TABLE public.veterinarian_profiles DROP CONSTRAINT IF EXISTS veterinarian_profiles_verification_status_check;
ALTER TABLE public.veterinarian_profiles ADD CONSTRAINT veterinarian_profiles_verification_status_check CHECK (verification_status IN ('pending', 'verified', 'rejected', 'requires_info'));
CREATE INDEX IF NOT EXISTS vet_profiles_status_idx ON public.veterinarian_profiles (verification_status);
CREATE INDEX IF NOT EXISTS vet_profiles_city_idx ON public.veterinarian_profiles (city);
CREATE INDEX IF NOT EXISTS vet_profiles_spec_idx ON public.veterinarian_profiles (specialization);

CREATE TABLE IF NOT EXISTS public.veterinarian_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  document_category text NOT NULL,
  document_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vet_documents_profile_idx ON public.veterinarian_documents (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS vet_documents_uid_idx ON public.veterinarian_documents (owner_firebase_uid);

CREATE TABLE IF NOT EXISTS public.veterinarian_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  day_of_week integer,
  specific_date date,
  start_time time NOT NULL,
  end_time time NOT NULL,
  slot_duration_minutes integer NOT NULL DEFAULT 30,
  timezone text NOT NULL DEFAULT 'UTC',
  is_available boolean NOT NULL DEFAULT true,
  block_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.veterinarian_availability ADD COLUMN IF NOT EXISTS block_reason text;
CREATE INDEX IF NOT EXISTS vet_availability_profile_idx ON public.veterinarian_availability (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS vet_availability_day_idx ON public.veterinarian_availability (day_of_week, specific_date);

CREATE TABLE IF NOT EXISTS public.veterinarian_patient_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  access_scope text NOT NULL DEFAULT 'full_history',
  granted_via text NOT NULL DEFAULT 'owner_explicit',
  appointment_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS vet_patient_access_pet_vet_uidx ON public.veterinarian_patient_access (pet_id, veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS vet_patient_access_pet_idx ON public.veterinarian_patient_access (pet_id, is_active);
CREATE INDEX IF NOT EXISTS vet_patient_access_vet_idx ON public.veterinarian_patient_access (veterinarian_profile_id, is_active);
CREATE INDEX IF NOT EXISTS vet_patient_access_owner_idx ON public.veterinarian_patient_access (owner_firebase_uid);

CREATE TABLE IF NOT EXISTS public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  veterinarian_id uuid REFERENCES public.veterinarians(id) ON DELETE SET NULL,
  veterinarian_profile_id uuid REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  clinic_id uuid REFERENCES public.clinics(id) ON DELETE SET NULL,
  owner_firebase_uid text,
  vet_firebase_uid text,
  appointment_date date,
  start_time time,
  end_time time,
  scheduled_at timestamptz NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  notes text,
  owner_notes text,
  vet_notes text,
  rejection_reason text,
  cancellation_reason text,
  follow_up_recommended_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS veterinarian_profile_id uuid REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS owner_firebase_uid text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS vet_firebase_uid text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS appointment_date date;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS start_time time;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS end_time time;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS owner_notes text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS vet_notes text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS rejection_reason text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS cancellation_reason text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS reschedule_reason text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS follow_up_recommended_date date;
CREATE INDEX IF NOT EXISTS appointments_owner_idx ON public.appointments (owner_id);
CREATE INDEX IF NOT EXISTS appointments_vet_idx ON public.appointments (veterinarian_id);
CREATE INDEX IF NOT EXISTS appointments_vet_profile_idx ON public.appointments (veterinarian_profile_id, appointment_date);
CREATE INDEX IF NOT EXISTS appointments_owner_uid_idx ON public.appointments (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS appointments_vet_uid_idx ON public.appointments (vet_firebase_uid);

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  scheduled_at timestamptz NOT NULL,
  status public.booking_status NOT NULL DEFAULT 'pending',
  total_price_cents integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_business_idx ON public.bookings (business_id);
CREATE INDEX IF NOT EXISTS bookings_customer_idx ON public.bookings (customer_id);

CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  veterinarian_id uuid REFERENCES public.veterinarians(id) ON DELETE CASCADE,
  rating integer NOT NULL,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_business_idx ON public.reviews (business_id);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  category text NOT NULL DEFAULT 'system',
  is_read boolean NOT NULL DEFAULT false,
  action_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id);

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  conversation_title text NOT NULL DEFAULT 'New Pet Care Chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_conversations_owner_uid_idx ON public.ai_conversations (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS ai_conversations_pet_idx ON public.ai_conversations (pet_id);
CREATE INDEX IF NOT EXISTS ai_conversations_updated_at_idx ON public.ai_conversations (updated_at);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  role text NOT NULL,
  message_content text NOT NULL,
  context_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_messages_conversation_idx ON public.ai_messages (conversation_id);
CREATE INDEX IF NOT EXISTS ai_messages_owner_uid_idx ON public.ai_messages (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS ai_messages_created_at_idx ON public.ai_messages (created_at);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  conversation_id uuid REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  model_name text NOT NULL,
  request_status text NOT NULL,
  input_token_count integer,
  output_token_count integer,
  latency_ms integer,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_logs_owner_uid_idx ON public.ai_usage_logs (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS ai_usage_logs_conversation_idx ON public.ai_usage_logs (conversation_id);

CREATE TABLE IF NOT EXISTS public.ai_pet_context_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  conversation_id uuid REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  context_categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  included_pet_profile boolean NOT NULL DEFAULT false,
  included_care_planner boolean NOT NULL DEFAULT false,
  included_health_records boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_pet_context_logs_owner_uid_idx ON public.ai_pet_context_logs (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS ai_pet_context_logs_pet_idx ON public.ai_pet_context_logs (pet_id);
CREATE INDEX IF NOT EXISTS ai_pet_context_logs_conversation_idx ON public.ai_pet_context_logs (conversation_id);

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
CREATE INDEX IF NOT EXISTS consultations_pet_idx ON public.consultations (pet_id);
CREATE INDEX IF NOT EXISTS consultations_vet_idx ON public.consultations (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS consultations_owner_idx ON public.consultations (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS consultations_followup_idx ON public.consultations (follow_up_date);

CREATE TABLE IF NOT EXISTS public.consultation_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id uuid NOT NULL REFERENCES public.consultations(id) ON DELETE CASCADE,
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  author_firebase_uid text NOT NULL,
  note_type text NOT NULL DEFAULT 'clinical_addendum',
  note_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS consultation_notes_consultation_idx ON public.consultation_notes (consultation_id);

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
CREATE INDEX IF NOT EXISTS prescriptions_pet_idx ON public.prescriptions (pet_id);
CREATE INDEX IF NOT EXISTS prescriptions_vet_idx ON public.prescriptions (veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS prescriptions_owner_idx ON public.prescriptions (owner_firebase_uid);

CREATE TABLE IF NOT EXISTS public.pet_weight_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  recorded_by_firebase_uid text NOT NULL,
  recorded_by_role text NOT NULL,
  weight_label text NOT NULL,
  weight_kg numeric(8, 3),
  notes text,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pet_weight_history_pet_idx ON public.pet_weight_history (pet_id);

CREATE TABLE IF NOT EXISTS public.veterinarian_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL UNIQUE REFERENCES public.appointments(id) ON DELETE CASCADE,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  rating integer NOT NULL,
  review_text text,
  vet_response text,
  vet_responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vet_reviews_profile_idx ON public.veterinarian_reviews (veterinarian_profile_id);

CREATE TABLE IF NOT EXISTS public.chat_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  veterinarian_profile_id uuid NOT NULL REFERENCES public.veterinarian_profiles(id) ON DELETE CASCADE,
  vet_firebase_uid text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS chat_conv_owner_vet_uidx ON public.chat_conversations (owner_firebase_uid, veterinarian_profile_id);
CREATE INDEX IF NOT EXISTS chat_conv_owner_idx ON public.chat_conversations (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS chat_conv_vet_idx ON public.chat_conversations (vet_firebase_uid);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  sender_firebase_uid text NOT NULL,
  sender_role text NOT NULL,
  message_text text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_conv_idx ON public.chat_messages (conversation_id);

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
CREATE INDEX IF NOT EXISTS medical_audit_pet_idx ON public.medical_record_audit_logs (pet_id);
CREATE INDEX IF NOT EXISTS medical_audit_actor_idx ON public.medical_record_audit_logs (actor_firebase_uid);
CREATE INDEX IF NOT EXISTS medical_audit_entity_idx ON public.medical_record_audit_logs (entity_type, entity_id, created_at DESC);

-- ============================================================================
-- PHASE 7: PET BUSINESS MARKETPLACE SCHEMA
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.business_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL,
  image_key text NOT NULL DEFAULT 'other_pet_care',
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_categories_active_idx ON public.business_categories (is_active, display_order);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'businesses' AND column_name = 'verification_status' AND data_type = 'USER-DEFINED'
  ) THEN
    ALTER TABLE public.businesses ALTER COLUMN verification_status DROP DEFAULT;
    ALTER TABLE public.businesses ALTER COLUMN verification_status TYPE text USING verification_status::text;
    ALTER TABLE public.businesses ALTER COLUMN verification_status SET DEFAULT 'pending';
  END IF;
END $$;

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS firebase_uid text,
  ADD COLUMN IF NOT EXISTS logo_path text,
  ADD COLUMN IF NOT EXISTS cover_photo_path text,
  ADD COLUMN IF NOT EXISTS gallery_paths jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS operating_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS supported_species jsonb NOT NULL DEFAULT '["Dogs","Cats","Birds","Fish & Aquatic","Rabbits","Hamsters & Small Mammals","Reptiles","Other Companion Animals"]'::jsonb,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS info_requested_reason text,
  ADD COLUMN IF NOT EXISTS reverification_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS suspended_reason text,
  ADD COLUMN IF NOT EXISTS verified_by_admin_uid text,
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS google_place_id text,
  ADD COLUMN IF NOT EXISTS geocoded_at timestamptz,
  ADD COLUMN IF NOT EXISTS geocode_source text;

UPDATE public.businesses b
SET firebase_uid = u.firebase_uid
FROM public.users u
WHERE b.owner_id = u.id AND b.firebase_uid IS NULL;

ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_verification_status_check;
ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_verification_status_check
  CHECK (verification_status IN ('pending', 'verified', 'rejected', 'requires_info'));
CREATE INDEX IF NOT EXISTS businesses_firebase_uid_idx ON public.businesses (firebase_uid);
CREATE INDEX IF NOT EXISTS businesses_city_idx ON public.businesses (city);
CREATE INDEX IF NOT EXISTS businesses_coords_idx ON public.businesses (latitude, longitude);
CREATE INDEX IF NOT EXISTS vet_profiles_coords_idx ON public.veterinarian_profiles (latitude, longitude);

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.business_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS primary_image_path text,
  ADD COLUMN IF NOT EXISTS image_paths jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS service_location text NOT NULL DEFAULT 'In-Store / Studio',
  ADD COLUMN IF NOT EXISTS booking_policy text,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_reported boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reported_reason text;
ALTER TABLE public.services ALTER COLUMN currency SET DEFAULT 'INR';
CREATE INDEX IF NOT EXISTS services_category_idx ON public.services (category);
CREATE INDEX IF NOT EXISTS services_active_idx ON public.services (is_active, is_archived);

CREATE TABLE IF NOT EXISTS public.business_verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  document_category text NOT NULL,
  document_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_docs_business_idx ON public.business_verification_documents (business_id);
CREATE INDEX IF NOT EXISTS business_docs_uid_idx ON public.business_verification_documents (owner_firebase_uid);

CREATE TABLE IF NOT EXISTS public.business_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  staff_firebase_uid text,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'service_staff',
  specialization text,
  availability_summary text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.business_staff DROP CONSTRAINT IF EXISTS business_staff_role_check;
ALTER TABLE public.business_staff
  ADD CONSTRAINT business_staff_role_check
  CHECK (role IN ('business_owner', 'business_manager', 'service_staff'));
CREATE INDEX IF NOT EXISTS business_staff_business_idx ON public.business_staff (business_id);
CREATE INDEX IF NOT EXISTS business_staff_firebase_idx ON public.business_staff (staff_firebase_uid);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'status' AND data_type = 'USER-DEFINED'
  ) THEN
    ALTER TABLE public.bookings ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE public.bookings ALTER COLUMN status TYPE text USING status::text;
    ALTER TABLE public.bookings ALTER COLUMN status SET DEFAULT 'pending';
  END IF;
END $$;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS staff_id uuid REFERENCES public.business_staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_firebase_uid text,
  ADD COLUMN IF NOT EXISTS business_firebase_uid text,
  ADD COLUMN IF NOT EXISTS booking_date date,
  ADD COLUMN IF NOT EXISTS start_time time,
  ADD COLUMN IF NOT EXISTS end_time time,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS service_location text,
  ADD COLUMN IF NOT EXISTS owner_notes text,
  ADD COLUMN IF NOT EXISTS business_notes text,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS reschedule_reason text,
  ADD COLUMN IF NOT EXISTS cancelled_by text,
  ADD COLUMN IF NOT EXISTS attachment_paths jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled', 'rescheduled', 'completed'));
CREATE INDEX IF NOT EXISTS bookings_date_idx ON public.bookings (business_id, booking_date);
CREATE INDEX IF NOT EXISTS bookings_staff_idx ON public.bookings (staff_id);

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS author_firebase_uid text,
  ADD COLUMN IF NOT EXISTS business_response text,
  ADD COLUMN IF NOT EXISTS business_responded_at timestamptz,
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS report_reason text,
  ADD COLUMN IF NOT EXISTS reported_by_uid text,
  ADD COLUMN IF NOT EXISTS moderated_by_admin_uid text,
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS reviews_booking_uidx ON public.reviews (booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS reviews_moderation_idx ON public.reviews (moderation_status);

CREATE TABLE IF NOT EXISTS public.business_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.services(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES public.business_staff(id) ON DELETE CASCADE,
  day_of_week integer,
  specific_date date,
  start_time time NOT NULL,
  end_time time NOT NULL,
  slot_duration_minutes integer NOT NULL DEFAULT 60,
  max_concurrent_bookings integer NOT NULL DEFAULT 1,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  is_available boolean NOT NULL DEFAULT true,
  block_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_availability_biz_idx ON public.business_availability (business_id);
CREATE INDEX IF NOT EXISTS business_availability_service_idx ON public.business_availability (service_id);
CREATE INDEX IF NOT EXISTS business_availability_staff_idx ON public.business_availability (staff_id);
CREATE INDEX IF NOT EXISTS business_availability_day_idx ON public.business_availability (day_of_week, specific_date);

CREATE TABLE IF NOT EXISTS public.business_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  customer_firebase_uid text NOT NULL,
  notes text,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_booking_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS business_customers_biz_uid_uidx ON public.business_customers (business_id, customer_firebase_uid);
CREATE INDEX IF NOT EXISTS business_customers_biz_idx ON public.business_customers (business_id);

CREATE TABLE IF NOT EXISTS public.business_chat_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  business_firebase_uid text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS biz_chat_conv_owner_biz_uidx ON public.business_chat_conversations (owner_firebase_uid, business_id);
CREATE INDEX IF NOT EXISTS biz_chat_conv_owner_idx ON public.business_chat_conversations (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS biz_chat_conv_biz_idx ON public.business_chat_conversations (business_id);

CREATE TABLE IF NOT EXISTS public.business_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.business_chat_conversations(id) ON DELETE CASCADE,
  sender_firebase_uid text NOT NULL,
  sender_role text NOT NULL,
  message_text text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS biz_chat_messages_conv_idx ON public.business_chat_messages (conversation_id);

CREATE TABLE IF NOT EXISTS public.business_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_firebase_uid text NOT NULL,
  actor_role text NOT NULL,
  business_id uuid REFERENCES public.businesses(id) ON DELETE SET NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  action text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_audit_biz_idx ON public.business_audit_logs (business_id);
CREATE INDEX IF NOT EXISTS business_audit_entity_idx ON public.business_audit_logs (entity_type, entity_id);

-- ============================================================================
-- PHASE 8: PLATFORM GOVERNANCE, AUDIT LOGS & ADMIN NOTIFICATIONS SCHEMA
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.platform_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_firebase_uid text NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  affected_entity text NOT NULL,
  entity_id text NOT NULL,
  summary text NOT NULL,
  request_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS platform_audit_actor_idx ON public.platform_audit_logs (actor_firebase_uid);
CREATE INDEX IF NOT EXISTS platform_audit_entity_idx ON public.platform_audit_logs (affected_entity, entity_id);
CREATE INDEX IF NOT EXISTS platform_audit_action_idx ON public.platform_audit_logs (action);
CREATE INDEX IF NOT EXISTS platform_audit_created_idx ON public.platform_audit_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_account_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_firebase_uid text NOT NULL,
  actor_role text NOT NULL,
  previous_role text,
  new_role text,
  previous_status text,
  new_status text,
  reason text,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_account_history_target_idx ON public.user_account_history (target_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  title_template text NOT NULL,
  message_template text NOT NULL,
  category text NOT NULL DEFAULT 'announcement',
  default_target_scope text NOT NULL DEFAULT 'all',
  default_target_role text,
  is_active boolean NOT NULL DEFAULT true,
  created_by_uid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_templates_active_idx ON public.notification_templates (is_active);

CREATE TABLE IF NOT EXISTS public.notification_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid REFERENCES public.notification_templates(id) ON DELETE SET NULL,
  title text NOT NULL,
  message text NOT NULL,
  category text NOT NULL DEFAULT 'announcement',
  action_url text,
  target_scope text NOT NULL DEFAULT 'all',
  target_role text,
  target_user_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  recipient_count integer NOT NULL DEFAULT 0,
  delivered_count integer NOT NULL DEFAULT 0,
  delivery_status text NOT NULL DEFAULT 'sent',
  created_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_by_uid text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_broadcasts_created_idx ON public.notification_broadcasts (created_at DESC);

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
`;

export function getSchemaBootstrapStatus(): { verified: boolean; error: string | null } {
  return {
    verified: isMockDbActive() ? true : schemaEnsured,
    error: lastSchemaError,
  };
}

export async function ensureDatabaseSchema(): Promise<void> {
  if (schemaEnsured || isMockDbActive()) {
    return;
  }
  if (!ensurePromise) {
    ensurePromise = (async () => {
      const pool = createPool();
      await pool.query(SCHEMA_BOOTSTRAP_SQL);
      schemaEnsured = true;
      lastSchemaError = null;
    })().catch((err) => {
      ensurePromise = null;
      lastSchemaError = err instanceof Error ? err.message : String(err);
      throw err;
    });
  }
  await ensurePromise;
}
