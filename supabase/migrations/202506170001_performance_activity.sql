-- Módulo 06: atividade pública agregada sem exposição de detalhes de treino.
-- Métricas privadas de desempenho continuam protegidas pelas políticas das
-- tabelas sessions, session_exercises e session_sets.

CREATE OR REPLACE FUNCTION public.get_profile_activity(profile_user_id UUID)
RETURNS TABLE (
  activity_date DATE,
  workout_count BIGINT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    sessions.completed_at::DATE AS activity_date,
    COUNT(*) AS workout_count
  FROM public.sessions
  WHERE sessions.user_id = profile_user_id
    AND sessions.status = 'completed'
    AND sessions.completed = TRUE
    AND sessions.completed_at IS NOT NULL
    AND sessions.completed_at >= CURRENT_DATE - INTERVAL '1 year'
    AND sessions.completed_at < CURRENT_DATE + INTERVAL '1 day'
  GROUP BY sessions.completed_at::DATE
  ORDER BY activity_date;
$$;

REVOKE ALL ON FUNCTION public.get_profile_activity(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_profile_activity(UUID)
  TO anon, authenticated;
