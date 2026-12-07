-- Script SQL para configurar o banco de dados do Forge Tracker
-- Execute este script no SQL Editor do Supabase Dashboard

-- ============================================
-- TABELA: users (perfis de usuários)
-- ============================================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  bio TEXT DEFAULT 'Foco constante e progressão contínua. ⚔️',
  instagram TEXT,
  avatar TEXT,
  weight TEXT,
  height TEXT,
  age TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- TABELA: cycles (fichas de treino)
-- ============================================
CREATE TABLE IF NOT EXISTS cycles (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  weeks INTEGER NOT NULL DEFAULT 8,
  days JSONB NOT NULL, -- Array de dias com exercícios
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

-- Migração não destrutiva para fichas personalizadas.
ALTER TABLE cycles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE cycles ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cycles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Ao migrar dados antigos, mantém a primeira ficha de cada usuário como ativa.
WITH ranked_cycles AS (
  SELECT
    user_id,
    id,
    ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY is_active DESC, sort_order ASC, created_at ASC, id ASC
    ) AS position
  FROM cycles
)
UPDATE cycles AS cycle
SET is_active = ranked.position = 1
FROM ranked_cycles AS ranked
WHERE cycle.user_id = ranked.user_id
  AND cycle.id = ranked.id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cycles_one_active_per_user
  ON cycles(user_id)
  WHERE is_active = TRUE;

-- ============================================
-- TABELA: sessions (sessões de treino)
-- ============================================
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  cycle_id TEXT NOT NULL,
  day_id TEXT NOT NULL,
  week INTEGER NOT NULL,
  completed BOOLEAN DEFAULT FALSE,
  date TEXT,
  notes TEXT,
  sets_data JSONB DEFAULT '{}', -- Dados de séries por exercício
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- TABELA: posts (feed social)
-- ============================================
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  user_avatar TEXT,
  user_name TEXT NOT NULL,
  user_tag TEXT NOT NULL,
  date TEXT NOT NULL,
  workout_name TEXT NOT NULL,
  caption TEXT,
  photo TEXT,
  likes INTEGER DEFAULT 0,
  has_liked BOOLEAN DEFAULT FALSE,
  comments JSONB DEFAULT '[]', -- Array de comentários
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Curtidas e comentários são normalizados para funcionarem por usuário.
CREATE TABLE IF NOT EXISTS post_likes (
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS post_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- TABELA: following (seguidores)
-- ============================================
CREATE TABLE IF NOT EXISTS following (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  following_user_id UUID,
  following_username TEXT NOT NULL,
  following_name TEXT NOT NULL,
  following_avatar TEXT,
  following_bio TEXT,
  following_instagram TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, following_username)
);

-- ============================================
-- ÍNDICES para melhor performance
-- ============================================
CREATE INDEX IF NOT EXISTS idx_cycles_user_id ON cycles(user_id);
CREATE INDEX IF NOT EXISTS idx_cycles_user_order ON cycles(user_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_cycle_week ON sessions(user_id, cycle_id, week);
CREATE INDEX IF NOT EXISTS idx_posts_user_id ON posts(user_id);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_post_likes_post_id ON post_likes(post_id);
CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON post_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_following_user_id ON following(user_id);

-- ============================================
-- RLS (Row Level Security) - Segurança
-- ============================================

-- Habilitar RLS em todas as tabelas
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE following ENABLE ROW LEVEL SECURITY;

-- Permite reexecutar este arquivo após ajustes sem erro de política duplicada.
DROP POLICY IF EXISTS "Users can view their own profile" ON users;
DROP POLICY IF EXISTS "Users can update their own profile" ON users;
DROP POLICY IF EXISTS "Users can insert their own profile" ON users;
DROP POLICY IF EXISTS "Users can view their own cycles" ON cycles;
DROP POLICY IF EXISTS "Users can create their own cycles" ON cycles;
DROP POLICY IF EXISTS "Users can update their own cycles" ON cycles;
DROP POLICY IF EXISTS "Users can delete their own cycles" ON cycles;
DROP POLICY IF EXISTS "Users can view their own sessions" ON sessions;
DROP POLICY IF EXISTS "Users can create their own sessions" ON sessions;
DROP POLICY IF EXISTS "Users can update their own sessions" ON sessions;
DROP POLICY IF EXISTS "Users can delete their own sessions" ON sessions;
DROP POLICY IF EXISTS "Authenticated users can view all posts" ON posts;
DROP POLICY IF EXISTS "Users can create their own posts" ON posts;
DROP POLICY IF EXISTS "Users can update their own posts" ON posts;
DROP POLICY IF EXISTS "Users can delete their own posts" ON posts;
DROP POLICY IF EXISTS "Authenticated users can view likes" ON post_likes;
DROP POLICY IF EXISTS "Users can create their own likes" ON post_likes;
DROP POLICY IF EXISTS "Users can delete their own likes" ON post_likes;
DROP POLICY IF EXISTS "Authenticated users can view comments" ON post_comments;
DROP POLICY IF EXISTS "Users can create their own comments" ON post_comments;
DROP POLICY IF EXISTS "Users can delete their own comments" ON post_comments;
DROP POLICY IF EXISTS "Users can view their own following list" ON following;
DROP POLICY IF EXISTS "Users can manage their own following list" ON following;
DROP POLICY IF EXISTS "Users can unfollow" ON following;

-- Políticas para users
CREATE POLICY "Users can view their own profile" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile" ON users
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Políticas para cycles
CREATE POLICY "Users can view their own cycles" ON cycles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own cycles" ON cycles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own cycles" ON cycles
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own cycles" ON cycles
  FOR DELETE USING (auth.uid() = user_id);

-- Troca a ficha ativa em uma única transação e somente para o usuário autenticado.
CREATE OR REPLACE FUNCTION public.activate_cycle(p_cycle_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.cycles
    WHERE user_id = auth.uid() AND id = p_cycle_id
  ) THEN
    RAISE EXCEPTION 'Ficha não encontrada';
  END IF;

  UPDATE public.cycles
  SET is_active = FALSE, updated_at = NOW()
  WHERE user_id = auth.uid() AND is_active = TRUE;

  UPDATE public.cycles
  SET is_active = TRUE, updated_at = NOW()
  WHERE user_id = auth.uid() AND id = p_cycle_id;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_cycle(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_cycle(TEXT) TO authenticated;

-- Políticas para sessions
CREATE POLICY "Users can view their own sessions" ON sessions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own sessions" ON sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own sessions" ON sessions
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own sessions" ON sessions
  FOR DELETE USING (auth.uid() = user_id);

-- Políticas para posts (públicos para todos os usuários autenticados)
CREATE POLICY "Authenticated users can view all posts" ON posts
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Users can create their own posts" ON posts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own posts" ON posts
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own posts" ON posts
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Authenticated users can view likes" ON post_likes
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Users can create their own likes" ON post_likes
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own likes" ON post_likes
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Authenticated users can view comments" ON post_comments
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Users can create their own comments" ON post_comments
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own comments" ON post_comments
  FOR DELETE USING (auth.uid() = user_id);

-- Políticas para following
CREATE POLICY "Users can view their own following list" ON following
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage their own following list" ON following
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can unfollow" ON following
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================
-- STORAGE: Bucket para fotos
-- ============================================
-- Execute este código no SQL Editor OU crie manualmente no painel Storage

INSERT INTO storage.buckets (id, name, public)
VALUES ('forge-photos', 'forge-photos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Políticas de storage
DROP POLICY IF EXISTS "Authenticated users can upload photos" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view photos" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own photos" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own photos" ON storage.objects;

CREATE POLICY "Authenticated users can upload photos" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'forge-photos' AND
    auth.role() = 'authenticated' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Anyone can view photos" ON storage.objects
  FOR SELECT USING (bucket_id = 'forge-photos');

CREATE POLICY "Users can update their own photos" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'forge-photos' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can delete their own photos" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'forge-photos' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

-- Cria o perfil dentro da mesma transação do cadastro, inclusive quando
-- a confirmação de e-mail estiver habilitada.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  BEGIN
    INSERT INTO public.users (id, email, name, username, bio)
    VALUES (
      NEW.id,
      COALESCE(NEW.email, ''),
      COALESCE(NULLIF(NEW.raw_user_meta_data->>'name', ''), 'Guerreiro da Força'),
      COALESCE(NULLIF(NEW.raw_user_meta_data->>'username', ''), 'user_' || LEFT(NEW.id::text, 8)),
      COALESCE(NULLIF(NEW.raw_user_meta_data->>'bio', ''), 'Foco constante e progressão contínua. ⚔️')
    );
  EXCEPTION WHEN unique_violation THEN
    INSERT INTO public.users (id, email, name, username, bio)
    VALUES (
      NEW.id,
      COALESCE(NEW.email, ''),
      COALESCE(NULLIF(NEW.raw_user_meta_data->>'name', ''), 'Guerreiro da Força'),
      COALESCE(NULLIF(NEW.raw_user_meta_data->>'username', ''), 'user') || '_' || LEFT(NEW.id::text, 8),
      COALESCE(NULLIF(NEW.raw_user_meta_data->>'bio', ''), 'Foco constante e progressão contínua. ⚔️')
    );
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Recupera contas criadas antes da instalação do trigger.
INSERT INTO public.users (id, email, name, username, bio)
SELECT
  account.id,
  COALESCE(account.email, ''),
  COALESCE(NULLIF(account.raw_user_meta_data->>'name', ''), 'Guerreiro da Força'),
  COALESCE(NULLIF(account.raw_user_meta_data->>'username', ''), 'user') || '_' || LEFT(account.id::text, 8),
  COALESCE(NULLIF(account.raw_user_meta_data->>'bio', ''), 'Foco constante e progressão contínua. ⚔️')
FROM auth.users AS account
WHERE NOT EXISTS (
  SELECT 1 FROM public.users AS profile WHERE profile.id = account.id
)
ON CONFLICT DO NOTHING;
