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
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  weeks INTEGER NOT NULL DEFAULT 8,
  days JSONB NOT NULL, -- Array de dias com exercícios
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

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
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_cycle_week ON sessions(cycle_id, week);
CREATE INDEX IF NOT EXISTS idx_posts_user_id ON posts(user_id);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_following_user_id ON following(user_id);

-- ============================================
-- RLS (Row Level Security) - Segurança
-- ============================================

-- Habilitar RLS em todas as tabelas
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE following ENABLE ROW LEVEL SECURITY;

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
ON CONFLICT (id) DO NOTHING;

-- Políticas de storage
CREATE POLICY "Authenticated users can upload photos" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'forge-photos' AND
    auth.role() = 'authenticated'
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
