import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '../supabaseClient';

interface AuthProps {
  linkError?: string;
}

export function Auth({ linkError }: AuthProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'request'>('login');
  const isLogin = mode === 'login';
  const isSignUp = mode === 'signup';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(linkError || '');
  const [message, setMessage] = useState('');
  const pending = useRef(false);

  const changeMode = (next: typeof mode) => {
    setMode(next);
    setError('');
    setMessage('');
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending.current) return;
    setError('');
    setMessage('');
    pending.current = true;
    setLoading(true);

    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      // O Supabase consome o callback na URL base antes de o app abrir a rota por hash.
      if (mode === 'request') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (error) throw error;
        setMessage('Se houver uma conta para esse e-mail, você receberá um link para redefinir a senha. Confira a caixa de entrada e o spam.');
      } else if (isLogin) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) throw signInError;
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: {
              name: name.trim(),
              username: username.trim().toLowerCase(),
              bio: 'Foco constante e progressão contínua. ⚔️',
            },
          },
        });

        if (signUpError) throw signUpError;

        if (data.session) {
          toast.success('Conta criada. Você já pode usar o app.');
        } else if (data.user?.identities?.length === 0) {
          changeMode('login');
          setMessage('Não foi possível confirmar um novo cadastro. Tente entrar ou use a opção de recuperar a senha.');
        } else if (data.user) {
          changeMode('login');
          setMessage('Cadastro recebido. Enviamos um e-mail de confirmação. Confira a caixa de entrada e o spam e abra o link antes de entrar.');
        } else {
          throw new Error('No user returned');
        }
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setError(
        code === 'email_not_confirmed' ? 'Confirme seu e-mail antes de entrar. Confira a caixa de entrada e o spam.'
        : code === 'invalid_credentials' ? 'E-mail ou senha incorretos.'
        : code === 'weak_password' ? 'A senha não atende aos requisitos de segurança. Escolha uma senha mais forte.'
        : code?.startsWith('over_') ? 'Muitas tentativas. Aguarde um pouco e tente novamente.'
        : mode === 'request' ? 'Não foi possível solicitar a recuperação. Tente novamente.'
        : isLogin ? 'Não foi possível entrar. Tente novamente.'
        : 'Não foi possível concluir o cadastro. Confira os dados e tente novamente.'
      );
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[28rem] items-center bg-forge-bg px-6 py-8 sm:border-x sm:border-forge-border">
      <div className="w-full">
        {/* Header */}
        <div className="mb-8">
          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-2xl border border-forge-accent/30 bg-forge-accent/10 p-3 text-rose-400">
              <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="m6.5 6.5 11 11" /><path d="m21 21-1-1" /><path d="m3 3 1 1" />
                <path d="m18 22 4-4" /><path d="m2 6 4-4" /><path d="m3 10 7-7" />
                <path d="m14 21 7-7" /><path d="M6.5 12.5 12.5 6.5" /><path d="m11.5 17.5 6-6" />
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white uppercase">
            Redefit
          </h1>
          <p className="mt-2 text-sm text-forge-muted">
            Organize seus treinos, acompanhe sua evolução e compartilhe seu progresso.
          </p>
        </div>

        {/* Form Card */}
        <div>
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-forge-border bg-forge-surface p-1">
            <button
              disabled={loading}
              aria-pressed={isLogin}
              onClick={() => changeMode('login')}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
                isLogin
                  ? 'bg-white text-black'
                  : 'text-forge-muted'
              }`}
            >
              Entrar
            </button>
            <button
              disabled={loading}
              aria-pressed={isSignUp}
              onClick={() => changeMode('signup')}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
                isSignUp
                  ? 'bg-white text-black'
                  : 'text-forge-muted'
              }`}
            >
              Criar conta
            </button>
          </div>

          <form onSubmit={handleSubmit} aria-busy={loading}>
          <fieldset className="flex flex-col gap-4" disabled={loading}>
            {isSignUp && (
              <>
                <div>
                  <label htmlFor="auth-name" className="text-sm text-zinc-400 font-mono block mb-1.5">
                    Nome Completo
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition"
                    placeholder="Ex: João Silva"
                  />
                </div>

                <div>
                  <label htmlFor="auth-username" className="text-sm text-zinc-400 font-mono block mb-1.5">
                    Username (@)
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition font-mono"
                    placeholder="Ex: joao_silva"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="text-sm text-zinc-400 font-mono block mb-1.5">
                Email
              </label>
              <input
                id="auth-email"
                autoComplete="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition"
                placeholder="seu@email.com"
              />
            </div>

            {mode !== 'request' && <div>
              <label htmlFor="auth-password" className="text-sm text-zinc-400 font-mono block mb-1.5">
                Senha
              </label>
              <input
                id="auth-password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition"
                placeholder="••••••••"
              />
            </div>}
            {mode === 'request' && <p className="text-sm text-zinc-400">Informe seu e-mail para recuperar o acesso.</p>}

            {error && (
              <div role="alert" className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}
            {message && (
              <div role="status" className="bg-[#22a05e]/10 border border-[#22a05e]/20 rounded-xl px-4 py-3 text-sm text-[#58c98b]">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="min-h-11 w-full rounded-full bg-forge-accent py-3.5 text-sm font-extrabold text-white disabled:opacity-50"
            >
              {loading ? 'Aguarde…' : isLogin ? 'Entrar' : isSignUp ? 'Criar conta' : 'Solicitar link'}
            </button>
          </fieldset>
          </form>

          {!isSignUp && <p className="text-sm text-center mt-2 font-mono">
            <button
              disabled={loading}
              onClick={() => changeMode(isLogin ? 'request' : 'login')}
              className="min-h-11 text-rose-400 hover:underline"
            >
              {isLogin ? 'Esqueci minha senha' : 'Voltar para o login'}
            </button>
          </p>}
        </div>

      </div>
    </div>
  );
}
