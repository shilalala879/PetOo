-- PetOo Phase 5: AI-Powered Pet Assistant
-- Supabase PostgreSQL Migration, Indexes, Foreign Keys & Row Level Security (RLS)
-- Preserves all Phase 1–4 tables and data.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ai_conversations (replaces Phase 1 stub with normalized Phase 5 schema)
DROP TABLE IF EXISTS public.ai_conversations CASCADE;
CREATE TABLE public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  pet_id uuid REFERENCES public.pets(id) ON DELETE SET NULL,
  conversation_title text NOT NULL DEFAULT 'New Pet Care Chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ai_conversations_owner_uid_idx ON public.ai_conversations (owner_firebase_uid);
CREATE INDEX ai_conversations_pet_idx ON public.ai_conversations (pet_id);
CREATE INDEX ai_conversations_updated_at_idx ON public.ai_conversations (updated_at DESC);

-- 2. ai_messages (ordered chat turns per conversation)
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  message_content text NOT NULL,
  context_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_messages_conversation_idx ON public.ai_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS ai_messages_owner_uid_idx ON public.ai_messages (owner_firebase_uid);

-- 3. ai_usage_logs (server-side Gemini usage, status, token counts, and latency telemetry)
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_firebase_uid text NOT NULL,
  conversation_id uuid REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  model_name text NOT NULL,
  request_status text NOT NULL CHECK (request_status IN ('success', 'error', 'rate_limited', 'timeout')),
  input_token_count integer,
  output_token_count integer,
  latency_ms integer,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_usage_logs_owner_uid_idx ON public.ai_usage_logs (owner_firebase_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_usage_logs_conversation_idx ON public.ai_usage_logs (conversation_id);

-- 4. ai_pet_context_logs (privacy-conscious metadata-only audit of context categories retrieved; never duplicates clinical text)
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

CREATE INDEX IF NOT EXISTS ai_pet_context_logs_owner_uid_idx ON public.ai_pet_context_logs (owner_firebase_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_pet_context_logs_pet_idx ON public.ai_pet_context_logs (pet_id);
CREATE INDEX IF NOT EXISTS ai_pet_context_logs_conversation_idx ON public.ai_pet_context_logs (conversation_id);

-- Automatic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ai_conversations_set_updated_at ON public.ai_conversations;
CREATE TRIGGER ai_conversations_set_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Enable Row Level Security (RLS) on all Phase 5 tables
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_pet_context_logs ENABLE ROW LEVEL SECURITY;

-- ai_conversations RLS policies (strict owner isolation + pet ownership verification on writes)
DROP POLICY IF EXISTS "ai_conversations_select_own" ON public.ai_conversations;
CREATE POLICY "ai_conversations_select_own"
  ON public.ai_conversations
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "ai_conversations_insert_own" ON public.ai_conversations;
CREATE POLICY "ai_conversations_insert_own"
  ON public.ai_conversations
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND (
      pet_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.pets p
        WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
      )
    )
  );

DROP POLICY IF EXISTS "ai_conversations_update_own" ON public.ai_conversations;
CREATE POLICY "ai_conversations_update_own"
  ON public.ai_conversations
  FOR UPDATE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND (
      pet_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.pets p
        WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
      )
    )
  );

DROP POLICY IF EXISTS "ai_conversations_delete_own" ON public.ai_conversations;
CREATE POLICY "ai_conversations_delete_own"
  ON public.ai_conversations
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- ai_messages RLS policies (strict owner isolation + conversation ownership verification)
DROP POLICY IF EXISTS "ai_messages_select_own" ON public.ai_messages;
CREATE POLICY "ai_messages_select_own"
  ON public.ai_messages
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "ai_messages_insert_own" ON public.ai_messages;
CREATE POLICY "ai_messages_insert_own"
  ON public.ai_messages
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "ai_messages_delete_own" ON public.ai_messages;
CREATE POLICY "ai_messages_delete_own"
  ON public.ai_messages
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- ai_usage_logs RLS policies (owner-read and owner-insert only)
DROP POLICY IF EXISTS "ai_usage_logs_select_own" ON public.ai_usage_logs;
CREATE POLICY "ai_usage_logs_select_own"
  ON public.ai_usage_logs
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "ai_usage_logs_insert_own" ON public.ai_usage_logs;
CREATE POLICY "ai_usage_logs_insert_own"
  ON public.ai_usage_logs
  FOR INSERT
  WITH CHECK (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- ai_pet_context_logs RLS policies (owner-read and owner-insert only + pet ownership check)
DROP POLICY IF EXISTS "ai_pet_context_logs_select_own" ON public.ai_pet_context_logs;
CREATE POLICY "ai_pet_context_logs_select_own"
  ON public.ai_pet_context_logs
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "ai_pet_context_logs_insert_own" ON public.ai_pet_context_logs;
CREATE POLICY "ai_pet_context_logs_insert_own"
  ON public.ai_pet_context_logs
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND (
      pet_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.pets p
        WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
      )
    )
  );
