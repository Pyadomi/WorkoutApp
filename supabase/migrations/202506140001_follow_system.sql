-- Módulo 04: relacionamentos de seguidores sobre a tabela public.following.

-- Recupera referências de registros legados sem remover dados.
UPDATE public.following AS relationship
SET following_user_id = profile.id
FROM public.users AS profile
WHERE relationship.following_user_id IS NULL
  AND relationship.following_username = profile.username;

ALTER TABLE public.following ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.following
  DROP CONSTRAINT IF EXISTS following_cannot_follow_self;
ALTER TABLE public.following
  ADD CONSTRAINT following_cannot_follow_self
  CHECK (user_id <> following_user_id) NOT VALID;

ALTER TABLE public.following
  DROP CONSTRAINT IF EXISTS following_target_user_id_fkey;
ALTER TABLE public.following
  ADD CONSTRAINT following_target_user_id_fkey
  FOREIGN KEY (following_user_id)
  REFERENCES public.users(id)
  ON DELETE CASCADE
  NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS idx_following_unique_relationship
  ON public.following(user_id, following_user_id)
  WHERE following_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_following_target_user_id
  ON public.following(following_user_id);

-- Mantém as contagens alinhadas às listas; referências legadas não resolvidas
-- permanecem preservadas, mas não são tratadas como perfis válidos.
CREATE OR REPLACE FUNCTION public.get_profile_counts(profile_user_id UUID)
RETURNS TABLE (followers_count BIGINT, following_count BIGINT)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      SELECT count(*)
      FROM public.following
      WHERE following_user_id = profile_user_id
    ),
    (
      SELECT count(*)
      FROM public.following
      WHERE user_id = profile_user_id
        AND following_user_id IS NOT NULL
    );
$$;

REVOKE ALL ON FUNCTION public.get_profile_counts(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_profile_counts(UUID) TO authenticated;

DROP POLICY IF EXISTS "Users can view their own following list" ON public.following;
DROP POLICY IF EXISTS "Users can manage their own following list" ON public.following;
DROP POLICY IF EXISTS "Users can unfollow" ON public.following;
DROP POLICY IF EXISTS "Authenticated users can view follow relationships" ON public.following;
DROP POLICY IF EXISTS "Users can follow from their own account" ON public.following;
DROP POLICY IF EXISTS "Users can unfollow from their own account" ON public.following;

CREATE POLICY "Authenticated users can view follow relationships"
  ON public.following
  FOR SELECT TO authenticated
  USING (TRUE);

CREATE POLICY "Users can follow from their own account"
  ON public.following
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND following_user_id IS NOT NULL
    AND auth.uid() <> following_user_id
  );

CREATE POLICY "Users can unfollow from their own account"
  ON public.following
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

REVOKE SELECT, UPDATE, TRUNCATE ON public.following FROM anon, authenticated;
GRANT SELECT (
  id,
  user_id,
  following_user_id,
  following_username,
  following_name,
  following_avatar,
  created_at
) ON public.following TO authenticated;
GRANT INSERT, DELETE ON public.following TO authenticated;

-- Garante que os campos desnormalizados sempre correspondam ao perfil alvo.
CREATE OR REPLACE FUNCTION public.prepare_follow_relationship()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id = NEW.following_user_id THEN
    RAISE EXCEPTION 'Não é permitido seguir o próprio perfil'
      USING ERRCODE = '23514';
  END IF;

  SELECT username, name, avatar, bio, instagram
  INTO
    NEW.following_username,
    NEW.following_name,
    NEW.following_avatar,
    NEW.following_bio,
    NEW.following_instagram
  FROM public.users
  WHERE id = NEW.following_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil alvo não encontrado'
      USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS before_follow_relationship_insert ON public.following;
CREATE TRIGGER before_follow_relationship_insert
  BEFORE INSERT ON public.following
  FOR EACH ROW EXECUTE FUNCTION public.prepare_follow_relationship();

CREATE OR REPLACE FUNCTION public.sync_profile_to_following()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.following
  SET
    following_username = NEW.username,
    following_name = NEW.name,
    following_avatar = NEW.avatar,
    following_bio = NEW.bio,
    following_instagram = NEW.instagram
  WHERE following_user_id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profile_updated_sync_following ON public.users;
CREATE TRIGGER on_profile_updated_sync_following
  AFTER UPDATE OF name, username, avatar, bio, instagram ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_to_following();

-- Retorna apenas os campos públicos necessários para as listas.
CREATE OR REPLACE FUNCTION public.get_profile_connections(
  profile_user_id UUID,
  connection_type TEXT
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  username TEXT,
  bio TEXT,
  avatar TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF connection_type = 'followers' THEN
    RETURN QUERY
      SELECT profile.id, profile.name, profile.username, profile.bio,
        profile.avatar, profile.created_at
      FROM public.following AS relationship
      JOIN public.users AS profile ON profile.id = relationship.user_id
      WHERE relationship.following_user_id = profile_user_id
      ORDER BY relationship.created_at DESC;
  ELSIF connection_type = 'following' THEN
    RETURN QUERY
      SELECT profile.id, profile.name, profile.username, profile.bio,
        profile.avatar, profile.created_at
      FROM public.following AS relationship
      JOIN public.users AS profile ON profile.id = relationship.following_user_id
      WHERE relationship.user_id = profile_user_id
      ORDER BY relationship.created_at DESC;
  ELSE
    RAISE EXCEPTION 'Tipo de conexão inválido'
      USING ERRCODE = '22023';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_profile_connections(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_profile_connections(UUID, TEXT)
  TO authenticated;
