-- Módulo 02: registro normalizado e histórico imutável de treinos.
-- Migração incremental: preserva e converte os dados existentes em public.sessions.

ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS status TEXT,
  ADD COLUMN IF NOT EXISTS cycle_name_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS day_name_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS duration_seconds INTEGER;

UPDATE public.sessions
SET
  status = CASE WHEN completed THEN 'completed' ELSE 'in_progress' END,
  started_at = COALESCE(created_at, NOW()),
  completed_at = CASE WHEN completed THEN COALESCE(created_at, NOW()) ELSE NULL END
WHERE status IS NULL OR started_at IS NULL;

UPDATE public.sessions AS session
SET
  cycle_name_snapshot = COALESCE(session.cycle_name_snapshot, cycle.name),
  day_name_snapshot = COALESCE(
    session.day_name_snapshot,
    (
      SELECT day->>'name'
      FROM jsonb_array_elements(cycle.days) AS day
      WHERE day->>'id' = session.day_id
      LIMIT 1
    )
  )
FROM public.cycles AS cycle
WHERE cycle.user_id = session.user_id
  AND cycle.id = session.cycle_id;

UPDATE public.sessions
SET
  cycle_name_snapshot = COALESCE(cycle_name_snapshot, 'Ficha removida'),
  day_name_snapshot = COALESCE(day_name_snapshot, 'Divisão removida'),
  status = COALESCE(status, 'in_progress'),
  started_at = COALESCE(started_at, created_at, NOW());

ALTER TABLE public.sessions
  ALTER COLUMN status SET DEFAULT 'in_progress',
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN cycle_name_snapshot SET NOT NULL,
  ALTER COLUMN day_name_snapshot SET NOT NULL,
  ALTER COLUMN started_at SET DEFAULT NOW(),
  ALTER COLUMN started_at SET NOT NULL;

ALTER TABLE public.sessions DROP CONSTRAINT IF EXISTS sessions_status_check;
ALTER TABLE public.sessions ADD CONSTRAINT sessions_status_check
  CHECK (status IN ('in_progress', 'completed', 'cancelled'));
ALTER TABLE public.sessions DROP CONSTRAINT IF EXISTS sessions_duration_seconds_check;
ALTER TABLE public.sessions ADD CONSTRAINT sessions_duration_seconds_check
  CHECK (duration_seconds IS NULL OR duration_seconds >= 0);

CREATE TABLE IF NOT EXISTS public.session_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  original_exercise_id TEXT,
  exercise_name TEXT NOT NULL,
  planned_sets INTEGER NOT NULL CHECK (planned_sets > 0),
  reps_target TEXT NOT NULL,
  rest_seconds INTEGER CHECK (rest_seconds IS NULL OR rest_seconds > 0),
  notes TEXT,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.session_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_exercise_id UUID NOT NULL REFERENCES public.session_exercises(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL CHECK (set_number > 0),
  is_extra BOOLEAN NOT NULL DEFAULT FALSE,
  weight NUMERIC(8,2) CHECK (weight IS NULL OR weight >= 0),
  reps INTEGER CHECK (reps IS NULL OR reps >= 0),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_exercise_id, set_number)
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_started
  ON public.sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user_status
  ON public.sessions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_session_exercises_session
  ON public.session_exercises(session_id, position);
CREATE INDEX IF NOT EXISTS idx_session_exercises_original
  ON public.session_exercises(original_exercise_id);
CREATE INDEX IF NOT EXISTS idx_session_sets_exercise
  ON public.session_sets(session_exercise_id, set_number);

-- Converte exercícios e séries legados enquanto a ficha original ainda existe.
INSERT INTO public.session_exercises (
  session_id, original_exercise_id, exercise_name, planned_sets,
  reps_target, rest_seconds, notes, position
)
SELECT
  session.id,
  exercise->>'id',
  COALESCE(exercise->>'name', 'Exercício removido'),
  GREATEST(COALESCE((exercise->>'sets')::INTEGER, 1), 1),
  COALESCE(exercise->>'repsTarget', '—'),
  NULLIF(exercise->>'restSeconds', '')::INTEGER,
  exercise->>'notes',
  exercise_row.ordinality - 1
FROM public.sessions AS session
JOIN public.cycles AS cycle
  ON cycle.user_id = session.user_id AND cycle.id = session.cycle_id
CROSS JOIN LATERAL jsonb_array_elements(cycle.days) AS day_row(day)
CROSS JOIN LATERAL jsonb_array_elements(day_row.day->'exercises')
  WITH ORDINALITY AS exercise_row(exercise, ordinality)
WHERE day_row.day->>'id' = session.day_id
  AND NOT EXISTS (
    SELECT 1 FROM public.session_exercises existing
    WHERE existing.session_id = session.id
  );

-- Se a ficha já foi removida, ainda preserva cada chave existente no JSON legado.
INSERT INTO public.session_exercises (
  session_id, original_exercise_id, exercise_name, planned_sets, reps_target, position
)
SELECT
  session.id,
  legacy_row.key,
  'Exercício removido',
  GREATEST(jsonb_array_length(legacy_row.value), 1),
  '—',
  legacy_row.ordinality - 1
FROM public.sessions AS session
CROSS JOIN LATERAL jsonb_each(COALESCE(session.sets_data, '{}'::jsonb))
  WITH ORDINALITY AS legacy_row(key, value, ordinality)
WHERE NOT EXISTS (
  SELECT 1 FROM public.session_exercises existing
  WHERE existing.session_id = session.id
    AND existing.original_exercise_id = legacy_row.key
);

INSERT INTO public.session_sets (
  session_exercise_id, set_number, is_extra, weight, reps, completed, completed_at
)
SELECT
  exercise.id,
  set_row.ordinality,
  set_row.ordinality > exercise.planned_sets,
  NULLIF(set_row.value->>'weight', '')::NUMERIC,
  NULLIF(set_row.value->>'reps', '')::INTEGER,
  COALESCE(set_row.value->>'weight', '') <> ''
    AND COALESCE(set_row.value->>'reps', '') <> '',
  CASE
    WHEN COALESCE(set_row.value->>'weight', '') <> ''
      AND COALESCE(set_row.value->>'reps', '') <> ''
    THEN COALESCE(session.completed_at, session.created_at)
    ELSE NULL
  END
FROM public.session_exercises AS exercise
JOIN public.sessions AS session ON session.id = exercise.session_id
CROSS JOIN LATERAL jsonb_array_elements(
  COALESCE(session.sets_data->exercise.original_exercise_id, '[]'::jsonb)
) WITH ORDINALITY AS set_row(value, ordinality)
ON CONFLICT (session_exercise_id, set_number) DO NOTHING;

ALTER TABLE public.session_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_sets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own session exercises" ON public.session_exercises;
DROP POLICY IF EXISTS "Users can create their own session exercises" ON public.session_exercises;
DROP POLICY IF EXISTS "Users can update their own session exercises" ON public.session_exercises;
DROP POLICY IF EXISTS "Users can delete their own session exercises" ON public.session_exercises;
CREATE POLICY "Users can view their own session exercises" ON public.session_exercises
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.sessions
    WHERE sessions.id = session_exercises.session_id
      AND sessions.user_id = auth.uid()
  ));
CREATE POLICY "Users can create their own session exercises" ON public.session_exercises
  FOR INSERT WITH CHECK (EXISTS (
    SELECT 1 FROM public.sessions
    WHERE sessions.id = session_exercises.session_id
      AND sessions.user_id = auth.uid()
  ));
CREATE POLICY "Users can update their own session exercises" ON public.session_exercises
  FOR UPDATE USING (EXISTS (
    SELECT 1 FROM public.sessions
    WHERE sessions.id = session_exercises.session_id
      AND sessions.user_id = auth.uid()
  ));
CREATE POLICY "Users can delete their own session exercises" ON public.session_exercises
  FOR DELETE USING (EXISTS (
    SELECT 1 FROM public.sessions
    WHERE sessions.id = session_exercises.session_id
      AND sessions.user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Users can view their own session sets" ON public.session_sets;
DROP POLICY IF EXISTS "Users can create their own session sets" ON public.session_sets;
DROP POLICY IF EXISTS "Users can update their own session sets" ON public.session_sets;
DROP POLICY IF EXISTS "Users can delete their own session sets" ON public.session_sets;
CREATE POLICY "Users can view their own session sets" ON public.session_sets
  FOR SELECT USING (EXISTS (
    SELECT 1
    FROM public.session_exercises
    JOIN public.sessions ON sessions.id = session_exercises.session_id
    WHERE session_exercises.id = session_sets.session_exercise_id
      AND sessions.user_id = auth.uid()
  ));
CREATE POLICY "Users can create their own session sets" ON public.session_sets
  FOR INSERT WITH CHECK (EXISTS (
    SELECT 1
    FROM public.session_exercises
    JOIN public.sessions ON sessions.id = session_exercises.session_id
    WHERE session_exercises.id = session_sets.session_exercise_id
      AND sessions.user_id = auth.uid()
  ));
CREATE POLICY "Users can update their own session sets" ON public.session_sets
  FOR UPDATE USING (EXISTS (
    SELECT 1
    FROM public.session_exercises
    JOIN public.sessions ON sessions.id = session_exercises.session_id
    WHERE session_exercises.id = session_sets.session_exercise_id
      AND sessions.user_id = auth.uid()
  ));
CREATE POLICY "Users can delete their own session sets" ON public.session_sets
  FOR DELETE USING (EXISTS (
    SELECT 1
    FROM public.session_exercises
    JOIN public.sessions ON sessions.id = session_exercises.session_id
    WHERE session_exercises.id = session_sets.session_exercise_id
      AND sessions.user_id = auth.uid()
  ));
