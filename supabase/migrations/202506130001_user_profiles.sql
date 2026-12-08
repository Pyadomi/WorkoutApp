-- Módulo 03: perfis públicos, edição segura e contagens sociais.
-- Reutiliza public.users, public.posts, public.following e o bucket forge-photos.

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view public profiles" ON public.users;
CREATE POLICY "Authenticated users can view public profiles" ON public.users
  FOR SELECT TO authenticated
  USING (TRUE);

-- Mesmo com a política pública, e-mail e dados pessoais não ficam consultáveis.
REVOKE SELECT ON TABLE public.users FROM anon, authenticated;
GRANT SELECT (id, name, username, bio, avatar, created_at)
  ON public.users TO authenticated;

REVOKE UPDATE ON TABLE public.users FROM anon, authenticated;
GRANT UPDATE (name, username, bio, avatar)
  ON public.users TO authenticated;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_name_length;
ALTER TABLE public.users ADD CONSTRAINT users_name_length
  CHECK (char_length(trim(name)) BETWEEN 2 AND 60) NOT VALID;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_username_format;
ALTER TABLE public.users ADD CONSTRAINT users_username_format
  CHECK (username ~ '^[A-Za-z0-9_]{3,30}$') NOT VALID;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_bio_length;
ALTER TABLE public.users ADD CONSTRAINT users_bio_length
  CHECK (bio IS NULL OR char_length(bio) <= 160) NOT VALID;

CREATE OR REPLACE FUNCTION public.get_profile_counts(profile_user_id UUID)
RETURNS TABLE (followers_count BIGINT, following_count BIGINT)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT count(*) FROM public.following WHERE following_user_id = profile_user_id),
    (SELECT count(*) FROM public.following WHERE user_id = profile_user_id);
$$;

REVOKE ALL ON FUNCTION public.get_profile_counts(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_profile_counts(UUID) TO authenticated;

-- Mantém os snapshots do feed alinhados quando o dono edita o perfil.
CREATE OR REPLACE FUNCTION public.sync_profile_to_posts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.posts
  SET
    user_name = NEW.name,
    user_tag = '@' || NEW.username,
    user_avatar = COALESCE(NEW.avatar, '')
  WHERE user_id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profile_updated_sync_posts ON public.users;
CREATE TRIGGER on_profile_updated_sync_posts
  AFTER UPDATE OF name, username, avatar ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_to_posts();

-- O bucket existente já separa objetos pela pasta auth.uid().
INSERT INTO storage.buckets (id, name, public)
VALUES ('forge-photos', 'forge-photos', TRUE)
ON CONFLICT (id) DO NOTHING;
