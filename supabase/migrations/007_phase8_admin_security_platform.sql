-- ============================================================================
-- PetOo Phase 8: Administration, Platform Governance, Audit Logs & Notifications
-- Non-destructive additive migration for Supabase PostgreSQL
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

-- Seed default platform_settings rows safely without overwriting existing customizations
INSERT INTO public.platform_settings (setting_key, setting_value, description)
VALUES
  (
    'app_branding',
    '{"appName":"PetOo","tagline":"One Platform. Every Pet. Smarter Care.","supportEmail":"support@petoo.app","logoStoragePath":null}'::jsonb,
    'Platform name, tagline, support email, and custom logo path.'
  ),
  (
    'maintenance_mode',
    '{"enabled":false,"message":"PetOo is undergoing scheduled maintenance. Please check back shortly.","updatedAt":null}'::jsonb,
    'Controls non-admin maintenance mode notice and API write restrictions.'
  ),
  (
    'notification_config',
    '{"announcementsEnabled":true,"careRemindersEnabled":true,"vetVerificationAlertsEnabled":true,"businessVerificationAlertsEnabled":true,"defaultCategory":"announcement"}'::jsonb,
    'Global notification channel and announcement defaults.'
  ),
  (
    'platform_config',
    '{"allowCustomPetSpecies":true,"allowPublicRegistration":true,"requireVetVerificationBeforePractice":true,"requireBusinessVerificationBeforeListing":true,"defaultCurrency":"INR"}'::jsonb,
    'General platform operational toggles and marketplace policies.'
  )
ON CONFLICT (setting_key) DO NOTHING;
