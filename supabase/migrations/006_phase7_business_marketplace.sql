-- PetOo Phase 7: Complete Pet Business Marketplace
-- Strictly additive, idempotent, non-destructive migration preserving all Phase 1-6 data.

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
  ADD COLUMN IF NOT EXISTS verified_by_admin_uid text;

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
