import { useRef, useState, type FormEvent } from "react"
import { supabase } from "../supabaseClient"

const minimumLength = 6

export function ChangePassword({ recovery, onBack }: { recovery: boolean; onBack: () => void }) {
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")
  const pending = useRef(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current || saved) return
    if (password.length < minimumLength) {
      setError(`Use pelo menos ${minimumLength} caracteres.`)
      return
    }
    if (password !== confirmation) {
      setError("As senhas não coincidem.")
      return
    }
    pending.current = true
    setBusy(true)
    setError("")
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setError(
          error.code === "same_password" ? "Escolha uma senha diferente da atual."
          : error.code === "weak_password" ? "Essa senha não atende aos requisitos de segurança. Escolha uma senha mais forte."
          : error.code === "reauthentication_needed" ? "Por segurança, entre novamente ou solicite um novo link de recuperação."
          : error.name === "AuthSessionMissingError" ? "Sua sessão expirou. Entre novamente ou solicite um novo link de recuperação."
          : "Não foi possível alterar a senha. Tente novamente.",
        )
        return
      }
      setPassword("")
      setConfirmation("")
      setVisible(false)
      setSaved(true)
    } catch {
      setError("Não foi possível alterar a senha. Verifique a conexão e tente novamente.")
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const leave = async () => {
    if (pending.current) return
    if (!recovery) {
      onBack()
      return
    }
    pending.current = true
    setBusy(true)
    setError("")
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" })
      if (error) throw error
      onBack()
    } catch {
      setError("Não foi possível encerrar esta sessão. Tente novamente.")
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#050505] px-4 py-8">
      <section aria-labelledby="password-title" className="w-full max-w-md rounded-2xl border border-zinc-900 bg-zinc-950 p-6">
        <p className="font-mono text-sm font-bold uppercase text-[#58c98b]">Segurança da conta</p>
        <h1 id="password-title" className="mt-1 text-xl font-black text-zinc-100">{recovery ? "Redefinir senha" : "Alterar senha"}</h1>
        {saved ? (
          <p role="status" className="mt-4 rounded-xl border border-[#22a05e]/30 bg-[#22a05e]/10 px-4 py-3 text-sm text-[#58c98b]">Senha alterada com sucesso.</p>
        ) : (
          <form onSubmit={submit} noValidate aria-busy={busy} className="mt-4">
            <fieldset disabled={busy} className="space-y-4">
              <p id="password-hint" className="text-sm text-zinc-400">Use pelo menos {minimumLength} caracteres para a nova senha.</p>
              {[
                { id: "new-password", label: "Nova senha", value: password, set: setPassword },
                { id: "confirm-password", label: "Confirme a nova senha", value: confirmation, set: setConfirmation },
              ].map((field) => (
                <label key={field.id} htmlFor={field.id} className="block text-sm font-bold text-zinc-300">
                  {field.label}
                  <input
                    id={field.id}
                    type={visible ? "text" : "password"}
                    value={field.value}
                    onChange={(event) => field.set(event.target.value)}
                    autoComplete="new-password"
                    minLength={minimumLength}
                    required
                    aria-describedby="password-hint"
                    className="mt-1 min-h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-white focus-visible:outline-2 focus-visible:outline-[#58c98b]"
                  />
                </label>
              ))}
              <button type="button" onClick={() => setVisible(!visible)} aria-controls="new-password confirm-password" className="min-h-11 rounded-lg px-2 text-sm font-bold text-[#58c98b] focus-visible:outline-2 focus-visible:outline-[#58c98b]">
                {visible ? "Ocultar senhas" : "Mostrar senhas"}
              </button>
              <button type="submit" className="min-h-11 w-full rounded-xl bg-[#22a05e] px-4 text-sm font-black text-black focus-visible:outline-2 focus-visible:outline-[#58c98b] disabled:opacity-50">
                {busy ? "Salvando…" : "Salvar nova senha"}
              </button>
            </fieldset>
          </form>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 px-4 py-3 text-sm text-red-300">{error}</p>}
        <button type="button" onClick={leave} disabled={busy} className="mt-3 min-h-11 rounded-lg px-2 text-sm font-bold text-zinc-300 hover:text-white focus-visible:outline-2 focus-visible:outline-[#58c98b] disabled:opacity-50">
          {recovery ? "Voltar ao login" : "Voltar ao perfil"}
        </button>
      </section>
    </main>
  )
}
