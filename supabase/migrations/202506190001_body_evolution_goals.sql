BEGIN;

-- user_body_metrics remains the one-row profile snapshot, including height.
CREATE TABLE public.body_weigh_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recorded_on date NOT NULL,
  weight_kg numeric(6,2) NOT NULL CHECK (weight_kg BETWEEN 20 AND 400),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX body_weigh_ins_owner_date ON public.body_weigh_ins
  (user_id, recorded_on DESC, created_at DESC, id DESC);

CREATE TABLE public.personal_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('weight', 'load')),
  exercise_key text,
  exercise_label text,
  initial_kg numeric(8,2),
  target_kg numeric(8,2) NOT NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (kind = 'weight' AND exercise_key IS NULL AND exercise_label IS NULL
      AND initial_kg IS NOT NULL AND initial_kg BETWEEN 20 AND 400
      AND target_kg BETWEEN 20 AND 400 AND initial_kg <> target_kg)
    OR
    (kind = 'load' AND exercise_key IS NOT NULL AND length(exercise_key) BETWEEN 1 AND 500
      AND exercise_label IS NOT NULL AND length(exercise_label) BETWEEN 1 AND 300
      AND initial_kg IS NULL AND target_kg BETWEEN 0.01 AND 999999.99)
  )
);
CREATE INDEX personal_goals_owner_created ON public.personal_goals (user_id, created_at DESC);

ALTER TABLE public.body_weigh_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_goals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.body_weigh_ins, public.personal_goals FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.body_weigh_ins, public.personal_goals TO authenticated;
GRANT UPDATE (recorded_on, weight_kg) ON public.body_weigh_ins TO authenticated;
GRANT UPDATE (exercise_key, exercise_label, target_kg, completed_at) ON public.personal_goals TO authenticated;
CREATE POLICY "Manage own weigh-ins" ON public.body_weigh_ins FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Manage own goals" ON public.personal_goals FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

INSERT INTO public.body_weigh_ins (user_id, recorded_on, weight_kg, created_at)
SELECT user_id, (updated_at AT TIME ZONE 'UTC')::date, weight_kg, updated_at
FROM public.user_body_metrics;

-- Capture existing profile form writes; height-only edits do not create weigh-ins.
CREATE FUNCTION public.capture_profile_weight() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF pg_trigger_depth() = 1 THEN
    IF TG_OP = 'INSERT' OR NEW.weight_kg IS DISTINCT FROM OLD.weight_kg THEN
      IF NOT EXISTS (
        SELECT 1 FROM (
          SELECT weight_kg FROM public.body_weigh_ins WHERE user_id = NEW.user_id
          ORDER BY recorded_on DESC, created_at DESC, id DESC LIMIT 1
        ) latest WHERE latest.weight_kg = NEW.weight_kg
      ) THEN
        INSERT INTO public.body_weigh_ins (user_id, recorded_on, weight_kg)
        VALUES (NEW.user_id, (now() AT TIME ZONE 'UTC')::date, NEW.weight_kg);
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER capture_profile_weight AFTER INSERT OR UPDATE OF weight_kg
ON public.user_body_metrics FOR EACH ROW EXECUTE FUNCTION public.capture_profile_weight();

-- Keep the existing profile snapshot in sync when history has a latest entry.
-- An empty history does not erase the legacy snapshot or height.
CREATE FUNCTION public.sync_latest_weight() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE owner_id uuid;
BEGIN
  IF pg_trigger_depth() = 1 THEN
    owner_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;
    UPDATE public.user_body_metrics AS metrics
    SET weight_kg = recent.weight_kg
    FROM (
      SELECT weight_kg FROM public.body_weigh_ins WHERE user_id = owner_id
      ORDER BY recorded_on DESC, created_at DESC, id DESC LIMIT 1
    ) recent
    WHERE metrics.user_id = owner_id AND metrics.weight_kg IS DISTINCT FROM recent.weight_kg;
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER sync_latest_weight AFTER INSERT OR UPDATE OR DELETE ON public.body_weigh_ins
FOR EACH ROW EXECUTE FUNCTION public.sync_latest_weight();
REVOKE EXECUTE ON FUNCTION public.capture_profile_weight(), public.sync_latest_weight()
FROM PUBLIC, anon, authenticated;

COMMIT;
