import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '../supabaseClient';

interface AuthProps {
  recovery?: boolean;
  linkError?: string;
  onPasswordUpdated: () => void;
}

export function Auth({ recovery, linkError, onPasswordUpdated }: AuthProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'request'>('login');
  const isLogin = mode === 'login';
  const isSignUp = !recovery && mode === 'signup';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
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
    if (recovery && password !== repeatPassword) {
      setError('As senhas não coincidem.');
      return;
    }
    pending.current = true;
    setLoading(true);

    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      if (recovery) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        toast.success('Senha alterada com sucesso.');
        onPasswordUpdated();
      } else if (mode === 'request') {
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
        : code === 'same_password' ? 'Escolha uma senha diferente da atual.'
        : code?.startsWith('over_') ? 'Muitas tentativas. Aguarde um pouco e tente novamente.'
        : recovery ? 'Não foi possível alterar a senha. Verifique se o link ainda é válido.'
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
          {recovery ? <h2 className="mb-4 text-lg font-bold text-white">Defina uma nova senha</h2> : <div className="flex gap-2 mb-6">
            <button
              disabled={loading}
              aria-pressed={isLogin}
              onClick={() => changeMode('login')}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
                isLogin
                  ? 'bg-[#22a05e] text-black'
                  : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
              }`}
            >
              Login
            </button>
            <button
              disabled={loading}
              aria-pressed={isSignUp}
              onClick={() => changeMode('signup')}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${
                isSignUp
                  ? 'bg-[#22a05e] text-black'
                  : 'bg-zinc-900 text-zinc-500 border border-zinc-800'
              }`}
            >
              Registro
            </button>
          </div>}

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

            {!recovery && <div>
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
            </div>}

            {(recovery || mode !== 'request') && <div>
              <label htmlFor="auth-password" className="text-sm text-zinc-400 font-mono block mb-1.5">
                {recovery ? 'Nova senha' : 'Senha'}
              </label>
              <input
                id="auth-password"
                autoComplete={recovery || isSignUp ? 'new-password' : 'current-password'}
                minLength={recovery ? 6 : undefined}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#22a05e] transition"
                placeholder="••••••••"
              />
            </div>}
            {recovery && <label className="text-sm text-zinc-400 font-mono">
              Confirme a nova senha
              <input type="password" required autoComplete="new-password" value={repeatPassword}
                onChange={(event) => setRepeatPassword(event.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-white focus-visible:outline-[#22a05e]" />
            </label>}
            {!recovery && mode === 'request' && <p className="text-sm text-zinc-400">Informe seu e-mail para recuperar o acesso.</p>}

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
              className="w-full bg-[#22a05e] text-black font-black py-3.5 rounded-xl text-sm uppercase tracking-wider hover:bg-[#1b804b] transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Aguarde…' : recovery ? 'Salvar nova senha' : isLogin ? 'Entrar' : isSignUp ? 'Criar conta' : 'Solicitar link'}
            </button>
          </fieldset>
          </form>

          {!recovery && !isSignUp && <p className="text-sm text-center mt-2 font-mono">
            <button
              disabled={loading}
              onClick={() => changeMode(isLogin ? 'request' : 'login')}
              className="min-h-11 text-[#58c98b] hover:underline"
            >
              {isLogin ? 'Esqueci minha senha' : 'Voltar para o login'}
            </button>
          </p>}
        </div>

        <p className="text-xs text-zinc-700 text-center mt-6 font-mono">
          Transforme seu treino em progressão contínua ⚔️
        </p>
      </div>
    </div>
  );
}
