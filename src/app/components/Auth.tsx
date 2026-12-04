import { useState } from 'react';
import { supabase } from '../supabaseClient';

interface AuthProps {
  onAuthSuccess: () => void;
}

export function Auth({ onAuthSuccess }: AuthProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        // Login
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (signInError) throw signInError;

        if (data.user) {
          onAuthSuccess();
        }
      } else {
        // Registro
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              name,
              username,
              bio: 'Foco constante e progressão contínua. ⚔️',
            },
          },
        });

        if (signUpError) throw signUpError;

        if (data.user) {
          // Criar perfil do usuário na tabela users
          const { error: profileError } = await supabase
            .from('users')
            .insert([
              {
                id: data.user.id,
                email: data.user.email,
                name,
                username,
                bio: 'Foco constante e progressão contínua. ⚔️',
              },
            ]);

          if (profileError) {
            console.error('Error creating profile:', profileError);
          }

          onAuthSuccess();
        }
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao autenticar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050505] px-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="p-3 bg-[#22a05e]/10 border border-[#22a05e]/30 text-[#22a05e] rounded-2xl">
              <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="m6.5 6.5 11 11" /><path d="m21 21-1-1" /><path d="m3 3 1 1" />
                <path d="m18 22 4-4" /><path d="m2 6 4-4" /><path d="m3 10 7-7" />
                <path d="m14 21 7-7" /><path d="M6.5 12.5 12.5 6.5" /><path d="m11.5 17.5 6-6" />
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-black tracking-widest text-zinc-100 uppercase">
            FORGE TRACKER
          </h1>
          <p className="text-sm text-zinc-500 font-mono mt-2">
            V3.0 PREMIUM
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-6">
          <div className="flex gap-2 mb-6">
            <button
              onClick={() => setIsLogin(true)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
                isLogin
                  ? 'bg-[#22a05e] text-black'
                  : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
              }`}
            >
              Login
            </button>
            <button
              onClick={() => setIsLogin(false)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
                !isLogin
                  ? 'bg-[#22a05e] text-black'
                  : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
              }`}
            >
              Registro
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {!isLogin && (
              <>
                <div>
                  <label className="text-xs text-zinc-500 font-mono block mb-1.5">
                    Nome Completo
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required={!isLogin}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition"
                    placeholder="Ex: João Silva"
                  />
                </div>

                <div>
                  <label className="text-xs text-zinc-500 font-mono block mb-1.5">
                    Username (@)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required={!isLogin}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition font-mono"
                    placeholder="Ex: joao_silva"
                  />
                </div>
              </>
            )}

            <div>
              <label className="text-xs text-zinc-500 font-mono block mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition"
                placeholder="seu@email.com"
              />
            </div>

            <div>
              <label className="text-xs text-zinc-500 font-mono block mb-1.5">
                Senha
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#22a05e] text-black font-black py-3.5 rounded-xl text-sm uppercase tracking-wider hover:bg-[#1b804b] transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Carregando...' : isLogin ? 'Entrar' : 'Criar Conta'}
            </button>
          </form>

          <p className="text-xs text-zinc-600 text-center mt-4 font-mono">
            {isLogin ? 'Primeira vez? ' : 'Já tem conta? '}
            <button
              onClick={() => setIsLogin(!isLogin)}
              className="text-[#22a05e] hover:underline"
            >
              {isLogin ? 'Criar conta' : 'Fazer login'}
            </button>
          </p>
        </div>

        <p className="text-xs text-zinc-700 text-center mt-6 font-mono">
          Transforme seu treino em progressão contínua ⚔️
        </p>
      </div>
    </div>
  );
}
