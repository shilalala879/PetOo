-- PetOo Phase 3: Smart Care Planner
-- Supabase PostgreSQL Migration, Indexes, Foreign Keys & Row Level Security (RLS)
-- Preserves all Phase 1 and Phase 2 tables.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. care_schedules (recurring schedule definitions)
DROP TABLE IF EXISTS public.care_schedules CASCADE;
CREATE TABLE public.care_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id uuid NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  task_type text NOT NULL,
  title text NOT NULL,
  description text,
  scheduled_time time,
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  repeat_frequency text NOT NULL CHECK (repeat_frequency IN ('daily', 'weekly', 'monthly', 'custom_interval', 'weekdays')),
  repeat_rule jsonb NOT NULL DEFAULT '{}'::jsonb,
  start_date date NOT NULL,
  end_date date,
  timezone text NOT NULL DEFAULT 'UTC',
  is_active boolean NOT NULL DEFAULT true,
  reminder_enabled boolean NOT NULL DEFAULT false,
  reminder_minutes_before integer NOT NULL DEFAULT 30 CHECK (reminder_minutes_before >= 0 AND reminder_minutes_before <= 10080),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT care_schedules_date_range_chk CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX care_schedules_owner_uid_idx ON public.care_schedules (owner_firebase_uid);
CREATE INDEX care_schedules_pet_idx ON public.care_schedules (pet_id);
CREATE INDEX care_schedules_active_idx ON public.care_schedules (is_active);

-- 2. care_tasks (individual and generated recurring task instances)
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
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  schedule_id uuid REFERENCES public.care_schedules(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS care_tasks_owner_uid_idx ON public.care_tasks (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS care_tasks_pet_idx ON public.care_tasks (pet_id);
CREATE INDEX IF NOT EXISTS care_tasks_date_idx ON public.care_tasks (scheduled_date);
CREATE INDEX IF NOT EXISTS care_tasks_status_idx ON public.care_tasks (status);
-- Guarantees zero duplicate recurring task instances per schedule & date
CREATE UNIQUE INDEX IF NOT EXISTS care_tasks_schedule_date_uidx
  ON public.care_tasks (schedule_id, scheduled_date);

-- 3. care_task_completions (immutable completion history + owner notes)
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
CREATE INDEX IF NOT EXISTS care_task_completions_completed_at_idx ON public.care_task_completions (completed_at DESC);

-- 4. care_reminders (in-app reminders + future push/email channel preparation)
CREATE TABLE IF NOT EXISTS public.care_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.care_tasks(id) ON DELETE CASCADE,
  owner_firebase_uid text NOT NULL,
  reminder_time timestamptz NOT NULL,
  notification_enabled boolean NOT NULL DEFAULT true,
  reminder_status text NOT NULL DEFAULT 'pending' CHECK (reminder_status IN ('pending', 'dismissed', 'completed', 'disabled')),
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'push', 'email')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS care_reminders_owner_uid_idx ON public.care_reminders (owner_firebase_uid);
CREATE INDEX IF NOT EXISTS care_reminders_task_idx ON public.care_reminders (task_id);
CREATE INDEX IF NOT EXISTS care_reminders_time_idx ON public.care_reminders (reminder_time);

-- 5. care_templates (species-specific configurable suggestions + owner custom templates)
CREATE TABLE IF NOT EXISTS public.care_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  species_category text NOT NULL,
  species_name text NOT NULL,
  task_type text NOT NULL,
  title text NOT NULL,
  description text,
  default_priority text NOT NULL DEFAULT 'Medium' CHECK (default_priority IN ('Low', 'Medium', 'High', 'Urgent')),
  suggested_frequency text,
  is_custom boolean NOT NULL DEFAULT false,
  owner_firebase_uid text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS care_templates_category_idx ON public.care_templates (species_category);
CREATE INDEX IF NOT EXISTS care_templates_owner_uid_idx ON public.care_templates (owner_firebase_uid);

-- Automatic updated_at triggers
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS care_schedules_set_updated_at ON public.care_schedules;
CREATE TRIGGER care_schedules_set_updated_at
  BEFORE UPDATE ON public.care_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS care_tasks_set_updated_at ON public.care_tasks;
CREATE TRIGGER care_tasks_set_updated_at
  BEFORE UPDATE ON public.care_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS care_reminders_set_updated_at ON public.care_reminders;
CREATE TRIGGER care_reminders_set_updated_at
  BEFORE UPDATE ON public.care_reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Enable Row Level Security (RLS) on all Phase 3 tables
ALTER TABLE public.care_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_task_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_templates ENABLE ROW LEVEL SECURITY;

-- care_schedules RLS policies (owner-only + pet ownership check on write)
DROP POLICY IF EXISTS "care_schedules_select_own" ON public.care_schedules;
CREATE POLICY "care_schedules_select_own"
  ON public.care_schedules
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "care_schedules_insert_own" ON public.care_schedules;
CREATE POLICY "care_schedules_insert_own"
  ON public.care_schedules
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.pets p
      WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "care_schedules_update_own" ON public.care_schedules;
CREATE POLICY "care_schedules_update_own"
  ON public.care_schedules
  FOR UPDATE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.pets p
      WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "care_schedules_delete_own" ON public.care_schedules;
CREATE POLICY "care_schedules_delete_own"
  ON public.care_schedules
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- care_tasks RLS policies (owner-only + pet ownership check on write)
DROP POLICY IF EXISTS "care_tasks_select_own" ON public.care_tasks;
CREATE POLICY "care_tasks_select_own"
  ON public.care_tasks
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "care_tasks_insert_own" ON public.care_tasks;
CREATE POLICY "care_tasks_insert_own"
  ON public.care_tasks
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.pets p
      WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "care_tasks_update_own" ON public.care_tasks;
CREATE POLICY "care_tasks_update_own"
  ON public.care_tasks
  FOR UPDATE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.pets p
      WHERE p.id = pet_id AND p.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "care_tasks_delete_own" ON public.care_tasks;
CREATE POLICY "care_tasks_delete_own"
  ON public.care_tasks
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- care_task_completions RLS policies (strict owner-only task history)
DROP POLICY IF EXISTS "care_task_completions_select_own" ON public.care_task_completions;
CREATE POLICY "care_task_completions_select_own"
  ON public.care_task_completions
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "care_task_completions_insert_own" ON public.care_task_completions;
CREATE POLICY "care_task_completions_insert_own"
  ON public.care_task_completions
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.care_tasks t
      WHERE t.id = task_id
        AND t.pet_id = pet_id
        AND t.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "care_task_completions_delete_own" ON public.care_task_completions;
CREATE POLICY "care_task_completions_delete_own"
  ON public.care_task_completions
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- care_reminders RLS policies
DROP POLICY IF EXISTS "care_reminders_select_own" ON public.care_reminders;
CREATE POLICY "care_reminders_select_own"
  ON public.care_reminders
  FOR SELECT
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "care_reminders_insert_own" ON public.care_reminders;
CREATE POLICY "care_reminders_insert_own"
  ON public.care_reminders
  FOR INSERT
  WITH CHECK (
    owner_firebase_uid = (auth.jwt() ->> 'sub')
    AND EXISTS (
      SELECT 1 FROM public.care_tasks t
      WHERE t.id = task_id AND t.owner_firebase_uid = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "care_reminders_update_own" ON public.care_reminders;
CREATE POLICY "care_reminders_update_own"
  ON public.care_reminders
  FOR UPDATE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "care_reminders_delete_own" ON public.care_reminders;
CREATE POLICY "care_reminders_delete_own"
  ON public.care_reminders
  FOR DELETE
  USING (owner_firebase_uid = (auth.jwt() ->> 'sub'));

-- care_templates RLS policies (read global defaults or own custom; write own custom only)
DROP POLICY IF EXISTS "care_templates_select_global_or_own" ON public.care_templates;
CREATE POLICY "care_templates_select_global_or_own"
  ON public.care_templates
  FOR SELECT
  USING (
    (is_custom = false AND is_active = true)
    OR owner_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "care_templates_insert_own_custom" ON public.care_templates;
CREATE POLICY "care_templates_insert_own_custom"
  ON public.care_templates
  FOR INSERT
  WITH CHECK (
    is_custom = true
    AND owner_firebase_uid = (auth.jwt() ->> 'sub')
  );

DROP POLICY IF EXISTS "care_templates_update_own_custom" ON public.care_templates;
CREATE POLICY "care_templates_update_own_custom"
  ON public.care_templates
  FOR UPDATE
  USING (is_custom = true AND owner_firebase_uid = (auth.jwt() ->> 'sub'))
  WITH CHECK (is_custom = true AND owner_firebase_uid = (auth.jwt() ->> 'sub'));

DROP POLICY IF EXISTS "care_templates_delete_own_custom" ON public.care_templates;
CREATE POLICY "care_templates_delete_own_custom"
  ON public.care_templates
  FOR DELETE
  USING (is_custom = true AND owner_firebase_uid = (auth.jwt() ->> 'sub'));
