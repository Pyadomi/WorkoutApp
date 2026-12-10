-- Módulo 05: feed filtrado, busca pública e exclusão segura de publicações.

CREATE INDEX IF NOT EXISTS idx_following_user_target
  ON public.following(user_id, following_user_id);

-- O filtro do feed acontece no banco, sem alterar a visualização pública dos
-- posts usada pelos perfis e pela rota individual.
CREATE OR REPLACE FUNCTION public.get_feed_posts()
RETURNS SETOF public.posts
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT post.*
  FROM public.posts AS post
  WHERE post.user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.following AS relationship
      WHERE relationship.user_id = auth.uid()
        AND relationship.following_user_id = post.user_id
    )
  ORDER BY post.created_at DESC
  LIMIT 50;
$$;

REVOKE ALL ON FUNCTION public.get_feed_posts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_feed_posts() TO authenticated;

-- Retorna somente colunas públicas e nunca inclui o próprio usuário.
CREATE OR REPLACE FUNCTION public.search_profiles(search_term TEXT)
RETURNS TABLE (
  id UUID,
  name TEXT,
  username TEXT,
  bio TEXT,
  avatar TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT profile.id, profile.name, profile.username, profile.bio,
    profile.avatar, profile.created_at
  FROM public.users AS profile
  WHERE profile.id <> auth.uid()
    AND char_length(trim(search_term)) > 0
    AND (
      profile.name ILIKE '%' || trim(search_term) || '%'
      OR profile.username ILIKE '%' || trim(leading '@' FROM search_term) || '%'
    )
  ORDER BY
    CASE
      WHEN lower(profile.username) = lower(trim(leading '@' FROM search_term))
        THEN 0
      WHEN lower(profile.name) = lower(trim(search_term)) THEN 1
      ELSE 2
    END,
    profile.name
  LIMIT 25;
$$;

REVOKE ALL ON FUNCTION public.search_profiles(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_profiles(TEXT) TO authenticated;

-- Reafirma no banco que apenas o autor pode excluir. As FKs existentes de
-- curtidas e comentários usam ON DELETE CASCADE.
DROP POLICY IF EXISTS "Users can delete their own posts" ON public.posts;
CREATE POLICY "Users can delete their own posts"
  ON public.posts
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
