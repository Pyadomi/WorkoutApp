-- Ajustes funcionais: métricas corporais privadas e validação de publicações.

CREATE TABLE IF NOT EXISTS public.user_body_metrics (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  height_cm NUMERIC(5,2) NOT NULL
    CHECK (height_cm BETWEEN 80 AND 250),
  weight_kg NUMERIC(6,2) NOT NULL
    CHECK (weight_kg BETWEEN 20 AND 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_body_metrics ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_body_metrics FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.user_body_metrics TO authenticated;

DROP POLICY IF EXISTS "Users can view their own body metrics"
  ON public.user_body_metrics;
DROP POLICY IF EXISTS "Users can create their own body metrics"
  ON public.user_body_metrics;
DROP POLICY IF EXISTS "Users can update their own body metrics"
  ON public.user_body_metrics;
DROP POLICY IF EXISTS "Users can delete their own body metrics"
  ON public.user_body_metrics;

CREATE POLICY "Users can view their own body metrics"
  ON public.user_body_metrics
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own body metrics"
  ON public.user_body_metrics
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own body metrics"
  ON public.user_body_metrics
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own body metrics"
  ON public.user_body_metrics
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_caption_length;
ALTER TABLE public.posts ADD CONSTRAINT posts_caption_length
  CHECK (caption IS NULL OR char_length(caption) <= 2000) NOT VALID;
