-- PetOo Phase 2: Complete Pet Management System
-- Supabase PostgreSQL Migration, Storage Bucket Configuration & Row Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. pet_species table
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

-- 2. pets table
CREATE TABLE IF NOT EXISTS public.pets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  species text NOT NULL,
  breed text,
  gender text,
  date_of_birth text,
  approximate_age text,
  color text,
  weight text,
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
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pets_owner_uid_idx ON public.pets (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS pets_category_idx ON public.pets (category);

-- 3. pet_photos table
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

-- 4. pet_documents table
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

-- Automatic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pets_set_updated_at ON public.pets;
CREATE TRIGGER pets_set_updated_at
  BEFORE UPDATE ON public.pets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.pet_species ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pet_documents ENABLE ROW LEVEL SECURITY;

-- pet_species policies (public/authenticated read of active or own custom species)
DROP POLICY IF EXISTS "pet_species_select_active_or_own" ON public.pet_species;
CREATE POLICY "pet_species_select_active_or_own"
  ON public.pet_species
  FOR SELECT
  USING (
    is_active = true
    OR created_by_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "pet_species_insert_own_custom" ON public.pet_species;
CREATE POLICY "pet_species_insert_own_custom"
  ON public.pet_species
  FOR INSERT
  WITH CHECK (
    is_custom = true
    AND created_by_firebase_uid = (auth.jwt() ->> 'sub')
  );

-- pets policies (strict owner-only isolation by Firebase UID JWT subject)
DROP POLICY IF EXISTS "pets_select_own" ON public.pets;
CREATE POLICY "pets_select_own"
  ON public.pets
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "pets_insert_own" ON public.pets;
CREATE POLICY "pets_insert_own"
  ON public.pets
  FOR INSERT
  WITH CHECK (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "pets_update_own" ON public.pets;
CREATE POLICY "pets_update_own"
  ON public.pets
  FOR UPDATE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "pets_delete_own" ON public.pets;
CREATE POLICY "pets_delete_own"
  ON public.pets
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- pet_photos policies
DROP POLICY IF EXISTS "pet_photos_select_own" ON public.pet_photos;
CREATE POLICY "pet_photos_select_own"
  ON public.pet_photos
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "pet_photos_insert_own" ON public.pet_photos;
CREATE POLICY "pet_photos_insert_own"
  ON public.pet_photos
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.pets p
      WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "pet_photos_update_own" ON public.pet_photos;
CREATE POLICY "pet_photos_update_own"
  ON public.pet_photos
  FOR UPDATE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "pet_photos_delete_own" ON public.pet_photos;
CREATE POLICY "pet_photos_delete_own"
  ON public.pet_photos
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- pet_documents policies
DROP POLICY IF EXISTS "pet_documents_select_own" ON public.pet_documents;
CREATE POLICY "pet_documents_select_own"
  ON public.pet_documents
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "pet_documents_insert_own" ON public.pet_documents;
CREATE POLICY "pet_documents_insert_own"
  ON public.pet_documents
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.pets p
      WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "pet_documents_delete_own" ON public.pet_documents;
CREATE POLICY "pet_documents_delete_own"
  ON public.pet_documents
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- 6. Supabase Storage bucket: pet-media (private, 5MB limit, validated image/PDF types)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'pet-media',
  'pet-media',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS policies (folder prefix = owner_firebase_uid)
DROP POLICY IF EXISTS "pet_media_select_own" ON storage.objects;
CREATE POLICY "pet_media_select_own"
  ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'pet-media'
    AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "pet_media_insert_own" ON storage.objects;
CREATE POLICY "pet_media_insert_own"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'pet-media'
    AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "pet_media_update_own" ON storage.objects;
CREATE POLICY "pet_media_update_own"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'pet-media'
    AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "pet_media_delete_own" ON storage.objects;
CREATE POLICY "pet_media_delete_own"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'pet-media'
    AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
  );
