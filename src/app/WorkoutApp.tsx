import { useState, useEffect, useRef } from "react"
import { Navigate, useLocation, useNavigate, useMatch } from "react-router"
import { Auth } from "./components/Auth"
import { ChangePassword } from "./components/ChangePassword"
import { ProfilePage } from "./components/ProfilePage"
import { PostCard } from "./components/PostCard"
import { PostDetail } from "./components/PostDetail"
import { ProfileSearch } from "./components/ProfileSearch"
import { supabase, signOut, authCallbackType, hasAuthCallback } from "./supabaseClient"
import { Icons } from "./components/Icons"
import { User, Cycle, Session, Post } from "./types"
import { loadFeedPosts } from "./social"
import { toast } from "sonner"
import { WorkoutPlans } from "./components/WorkoutPlans"
import { WorkoutTracker } from "./components/WorkoutTracker"
import { EvolutionDashboard } from "./components/EvolutionDashboard"
import { BodyEvolution, PersonalGoals } from "./components/BodyEvolution"
import { Home, TrendingUp } from "lucide-react"

const recoveryKey = "forge.pending-password-recovery"

export default function WorkoutApp() {
  const navigate = useNavigate()
  const location = useLocation()
  const profileUsername = useMatch("/profile/:username")?.params.username
  const postId = useMatch("/post/:postId")?.params.postId
  const isSearch = location.pathname === "/search"
  const isPasswordPage = location.pathname === "/alterar-senha"
  const activeTab = location.pathname === "/historico" ? "evolucao" : location.pathname.slice(1) || "hoje"
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [authId, setAuthId] = useState<string | null>(null)
  const [profileError, setProfileError] = useState(false)
  const [profileAttempt, setProfileAttempt] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const [linkError, setLinkError] = useState("")

  // Estados do app
  const [cycles, setCycles] = useState<Cycle[]>([])
  const [activeCycleId, setActiveCycleId] = useState<string>("")
  const [currentWeek, setCurrentWeek] = useState(1)
  const [currentDayId, setCurrentDayId] = useState("")
  const [sessions, setSessions] = useState<Record<string, Session>>({})
  const [workoutHistory, setWorkoutHistory] = useState<Session[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [savingPlan, setSavingPlan] = useState(false)
  const planPending = useRef(false)
  const request = useRef(0)
  const [dataStatus, setDataStatus] = useState({ training: "loading", feed: "loading" })
  const [dataReady, setDataReady] = useState({ training: false, feed: false })

  // Verificar autenticação ao carregar
  useEffect(() => {
    let active = true
    let confirmationPending = authCallbackType === "signup" || authCallbackType === "email"
    if (hasAuthCallback) {
      void supabase.auth.initialize().then(({ error }) => {
        if (!error || !active) return
        confirmationPending = false
        setLinkError("O link de e-mail expirou ou é inválido. Para redefinir a senha, solicite um novo link.")
        window.history.replaceState(null, "", window.location.pathname)
        navigate("/", { replace: true })
      })
    }
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY" && session) setRecovery(true)
        try {
          // Marca apenas a sessão já validada pelo Supabase, nunca o tipo vindo da URL.
          if (event === "PASSWORD_RECOVERY" && session) {
            sessionStorage.setItem(recoveryKey, session.user.id)
          } else if (event === "INITIAL_SESSION" && session) {
            if (sessionStorage.getItem(recoveryKey) === session.user.id) setRecovery(true)
          } else if (!session) {
            sessionStorage.removeItem(recoveryKey)
          }
        } catch {
          // Sem storage, o fluxo continua enquanto a página estiver aberta.
        }
        if (event === "SIGNED_IN" && session && confirmationPending) {
          confirmationPending = false
          toast.success("E-mail confirmado com sucesso.")
        }
        if (!session) setRecovery(false)
        setAuthId(session?.user.id ?? null)
        setAuthReady(true)
      },
    )

    return () => {
      active = false
      authListener?.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    let active = true
    setUser(null)
    setProfileError(false)
    setCycles([])
    setActiveCycleId("")
    setSessions({})
    setWorkoutHistory([])
    setPosts([])
    setDataReady({ training: false, feed: false })
    setDataStatus({ training: "loading", feed: "loading" })
    if (authId) {
      const load = async () => {
        try {
          const { data, error } = await supabase
            .from("users")
            .select("id,name,username,bio,avatar,created_at")
            .eq("id", authId)
            .maybeSingle()
          if (error || !data) throw error || new Error("Perfil não encontrado")
          if (!active) return
          setUser(data as User)
          await loadUserData(authId)
        } catch (error) {
          if (!active) return
          console.error("Error loading profile:", error)
          setProfileError(true)
        }
      }
      void load()
    }
    return () => {
      active = false
      request.current++
    }
  }, [authId, profileAttempt])

  // Inicializar currentDayId quando o ciclo mudar
  useEffect(() => {
    const active = cycles.find((c) => c.id === activeCycleId)
    if (
      active &&
      active.days.length > 0 &&
      !active.days.some((day) => day.id === currentDayId)
    ) {
      setCurrentDayId(active.days[0].id)
    }
  }, [activeCycleId, cycles])

  const loadUserData = async (userId: string) => {
    const ticket = ++request.current
    setDataStatus({ training: "loading", feed: "loading" })
    await Promise.all([loadTraining(userId, ticket), loadFeed(userId, ticket)])
  }

  const loadFeed = async (userId: string, ticket: number) => {
    try {
      const next = await loadFeedPosts(userId)
      if (ticket !== request.current) return
      setPosts(next)
      setDataReady((state) => ({ ...state, feed: true }))
      setDataStatus((state) => ({ ...state, feed: "ready" }))
    } catch (error) {
      if (ticket !== request.current) return
      console.error("Error loading feed:", error)
      setDataStatus((state) => ({ ...state, feed: "error" }))
    }
  }

  const loadTraining = async (userId: string, ticket: number) => {
    try {
      const { data: userCycles, error: cyclesError } = await supabase
        .from("cycles")
        .select("*")
        .eq("user_id", userId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })

      if (cyclesError) throw cyclesError

      const loadedCycles = userCycles as Cycle[] || []
      const selectedCycle =
        loadedCycles.find((cycle) => cycle.is_active) || loadedCycles[0]
      const userSessions: Session[] = []
      for (let offset = 0;;) {
        const { data, error } = await supabase.from("sessions")
          .select("*, session_exercises(*, session_sets(*))")
          .eq("user_id", userId)
          .order("started_at", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + 199)
        if (error) throw error
        if (!data?.length || ticket !== request.current) break
        userSessions.push(...data as Session[])
        offset += data.length
      }
      if (ticket !== request.current) return

      const sessionsMap: Record<string, Session> = {}
      const normalizedSessions = (userSessions || []).map((session) => ({
        ...session,
        session_exercises: (session.session_exercises || [])
          .sort(
            (a: { position: number }, b: { position: number }) =>
              a.position - b.position,
          )
          .map((exercise: { session_sets?: { set_number?: number }[] }) => ({
            ...exercise,
            session_sets: (exercise.session_sets || []).sort(
              (a, b) => (a.set_number || 0) - (b.set_number || 0),
            ),
          })),
      })) as Session[]
      normalizedSessions.forEach((session) => {
        const key = `${session.cycle_id}_w${session.week}_d${session.day_id}`
        if (
          !sessionsMap[key] ||
          (sessionsMap[key].status !== "in_progress" &&
            session.status === "in_progress")
        ) {
          sessionsMap[key] = session
        }
      })
      setSessions(sessionsMap)
      setWorkoutHistory(normalizedSessions)
      setCycles(loadedCycles)
      setActiveCycleId(selectedCycle?.id || "")
      setDataReady((state) => ({ ...state, training: true }))
      setDataStatus((state) => ({ ...state, training: "ready" }))
    } catch (error) {
      if (ticket !== request.current) return
      console.error("Error loading training:", error)
      setDataStatus((state) => ({ ...state, training: "error" }))
    }
  }

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
      navigate("/", { replace: true })
      toast.success("Sessão encerrada.")
    } catch {
      toast.error("Não foi possível sair. Tente novamente.")
    } finally {
      setSigningOut(false)
    }
  }

  const savePlan = async (plan: Cycle) => {
    if (!user || planPending.current) return false
    planPending.current = true
    setSavingPlan(true)
    const existing = cycles.find((cycle) => cycle.id === plan.id)
    const isFirstPlan = cycles.length === 0
    const payload = {
      id: plan.id,
      user_id: user.id,
      name: plan.name,
      description: plan.description || null,
      weeks: plan.weeks,
      days: plan.days,
      is_active: existing?.is_active || isFirstPlan,
      sort_order: existing?.sort_order ?? cycles.length,
      updated_at: new Date().toISOString(),
    }

    try {
      const query = existing
        ? supabase
            .from("cycles")
            .update(payload)
            .eq("id", plan.id)
            .eq("user_id", user.id)
        : supabase.from("cycles").insert(payload)
      const { data, error } = await query.select().single()
      if (error) throw error

      const savedPlan = data as Cycle
      setCycles((current) =>
        existing
          ? current.map((cycle) =>
              cycle.id === savedPlan.id ? savedPlan : cycle,
            )
          : [...current, savedPlan],
      )
      if (isFirstPlan) {
        setActiveCycleId(savedPlan.id)
        setCurrentDayId(savedPlan.days[0]?.id || "")
      }
      toast.success(existing ? "Ficha atualizada" : "Ficha criada")
      return true
    } catch (error) {
      console.error("Error saving plan:", error)
      toast.error("Não foi possível salvar a ficha. Tente novamente.")
      return false
    } finally {
      planPending.current = false
      setSavingPlan(false)
    }
  }

  const activatePlan = async (planId: string) => {
    if (!user || planPending.current) return false
    if (planId === activeCycleId) return true
    planPending.current = true
    setSavingPlan(true)
    try {
      const { error } = await supabase.rpc("activate_cycle", {
        p_cycle_id: planId,
      })
      if (error) throw error
      setCycles((current) =>
        current.map((cycle) => ({ ...cycle, is_active: cycle.id === planId })),
      )
      const nextPlan = cycles.find((cycle) => cycle.id === planId)
      setActiveCycleId(planId)
      setCurrentDayId(nextPlan?.days[0]?.id || "")
      setCurrentWeek(1)
      toast.success("Ficha ativada. A aba de treinos foi atualizada.")
      return true
    } catch (error) {
      console.error("Error activating plan:", error)
      toast.error("Não foi possível ativar a ficha. Tente novamente.")
      return false
    } finally {
      planPending.current = false
      setSavingPlan(false)
    }
  }

  const deletePlan = async (planId: string) => {
    if (!user || planPending.current) return false
    planPending.current = true
    setSavingPlan(true)
    const deletingActivePlan = planId === activeCycleId
    const replacement = cycles.find((cycle) => cycle.id !== planId)
    try {
      if (deletingActivePlan && replacement) {
        const { error: activationError } = await supabase.rpc(
          "activate_cycle",
          {
            p_cycle_id: replacement.id,
          },
        )
        if (activationError) throw activationError
      }
      const { data, error } = await supabase
        .from("cycles")
        .delete()
        .eq("id", planId)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle()
      if (error || !data) throw error || new Error("Ficha não encontrada")

      setCycles((current) =>
        current
          .filter((cycle) => cycle.id !== planId)
          .map((cycle) => ({
            ...cycle,
            is_active: deletingActivePlan
              ? cycle.id === replacement?.id
              : cycle.is_active,
          })),
      )
      if (deletingActivePlan) {
        setActiveCycleId(replacement?.id || "")
        setCurrentDayId(replacement?.days[0]?.id || "")
        setCurrentWeek(1)
      }
      toast.success("Ficha excluída. O histórico de treinos foi preservado.")
      return true
    } catch (error) {
      console.error("Error deleting plan:", error)
      toast.error("Não foi possível excluir a ficha")
      if (deletingActivePlan && replacement) await loadUserData(user.id)
      return false
    } finally {
      planPending.current = false
      setSavingPlan(false)
    }
  }

  const activeCycle = cycles.find((c) => c.id === activeCycleId) || cycles[0]
  const currentDay =
    activeCycle?.days.find((d) => d.id === currentDayId) || activeCycle?.days[0]
  const sessionKey = `${activeCycleId}_w${currentWeek}_d${currentDay?.id}`

  const handleWorkoutCompleted = async (
    session: Session,
    photoFile: File | null,
  ) => {
    if (!user) return
    let uploadedPath = ""
    try {
      let photoUrl = ""
      let photoFailed = false
      if (photoFile) {
          const extension = photoFile.type === "image/png" ? "png" : photoFile.type === "image/webp" ? "webp" : "jpg"
          const path = `${user.id}/posts/${crypto.randomUUID()}.${extension}`
          const { error: uploadError } = await supabase.storage
            .from("forge-photos")
            .upload(path, photoFile, { contentType: photoFile.type })
          if (uploadError) {
            photoFailed = true
          } else {
            uploadedPath = path
            photoUrl = supabase.storage.from("forge-photos").getPublicUrl(path).data.publicUrl
          }
      }
      const { error: postError } = await supabase.from("posts").insert({
        user_id: user.id,
        user_avatar: user.avatar || "",
        user_name: user.name,
        user_tag: `@${user.username}`,
        date: "Agora",
        workout_name: `${session.day_name_snapshot} (Semana ${session.week})`,
        caption: "Mais uma sessão finalizada!",
        photo: photoUrl,
      })
      if (postError) throw postError
      if (photoFailed) toast.warning("Treino salvo e publicado sem foto. Você pode adicionar a foto ao editar a publicação.")
      else toast.success("Treino salvo no histórico e publicado")
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("forge-photos").remove([uploadedPath])
      console.error("Error publishing completed workout:", error)
      toast.error("Treino salvo; não foi possível publicar no feed")
    }
  }

  const deleteWorkout = async (session: Session) => {
    if (!user) return false
    try {
      const { data, error } = await supabase
        .from("sessions")
        .delete()
        .eq("id", session.id)
        .eq("user_id", user.id)
        .eq("status", "completed")
        .select("id")
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error("Treino não encontrado ou sem permissão")

      setWorkoutHistory((current) =>
        current.filter((item) => item.id !== session.id),
      )
      setSessions((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([, item]) => item.id !== session.id),
        ),
      )
      toast.success("Treino excluído do histórico")
      return true
    } catch (error) {
      console.error("Error deleting workout:", error)
      toast.error("Não foi possível excluir o treino")
      return false
    }
  }

  const getProgress = () => {
    if (!activeCycle) return { percent: 0, done: 0, total: 0 }
    const total = activeCycle.weeks * activeCycle.days.length
    let done = 0
    for (let w = 1; w <= activeCycle.weeks; w++) {
      for (const d of activeCycle.days) {
        if (
          workoutHistory.some(
            (session) =>
              session.cycle_id === activeCycleId &&
              session.week === w &&
              session.day_id === d.id &&
              session.status === "completed",
          )
        ) {
          done++
        }
      }
    }
    return {
      percent: total > 0 ? Math.round((done / total) * 100) : 0,
      done,
      total,
    }
  }

  const progress = getProgress()

  if (!authReady || (authId && !recovery && !isPasswordPage && user?.id !== authId && !profileError)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <div className="text-center" role="status">
          <div aria-hidden="true" className="motion-safe:animate-spin rounded-full h-12 w-12 border-b-2 border-[#22a05e] mx-auto mb-4"></div>
          <p className="text-zinc-400 text-sm font-mono">{authId ? "Carregando seu perfil…" : "Verificando sessão…"}</p>
        </div>
      </div>
    )
  }

  if (!authId) {
    return <Auth key={linkError || "auth"} linkError={linkError} />
  }
  if (recovery && !isPasswordPage) return <Navigate to="/alterar-senha" replace />
  if (isPasswordPage) {
    return (
      <ChangePassword
        key={`${authId}:${recovery}`}
        recovery={recovery}
        onBack={() => navigate(
          recovery || user?.id !== authId ? "/" : `/profile/${user.username}`,
          { replace: true },
        )}
      />
    )
  }
  if (!user || user.id !== authId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#050505] p-4 text-sm text-zinc-200">
        <p role="alert">Você entrou, mas não foi possível carregar seu perfil.</p>
        <button className="min-h-11 rounded-xl bg-[#22a05e] px-4 font-bold text-black" onClick={() => setProfileAttempt((n) => n + 1)}>Tentar novamente</button>
        <button className="min-h-11 px-4" disabled={signingOut} onClick={handleSignOut}>{signingOut ? "Saindo…" : "Sair"}</button>
      </div>
    )
  }

  const section = activeTab === "feed" ? "feed" : "training"
  const showPrimary = !profileUsername && !postId && !isSearch
  const showSection = showPrimary && dataReady[section]
  const origin = (location.state as { from?: string } | null)?.from
  const evolution = ["/evolucao", "/historico", "/peso", "/metas"].includes(location.pathname)
  const workout = activeTab === "hoje" || activeTab === "fichas"
  const trainingStatusVisible = ["hoje", "inicio", "fichas", "evolucao", "metas", "feed"].includes(activeTab)
  const tabStyle = "flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-[#58c98b]"
  const navigation = [
    { label: "Início", path: "/inicio", active: activeTab === "inicio", icon: <Home size={18} /> },
    { label: "Treinos", path: "/", active: workout, icon: <Icons.Dumbbell /> },
    { label: "Evolução", path: "/evolucao", active: evolution, icon: <TrendingUp size={18} /> },
    { label: "Social", path: "/feed", active: activeTab === "feed" || isSearch || !!postId, icon: <Icons.Rss /> },
    { label: "Perfil", path: `/profile/${user.username}`, active: !!profileUsername, icon: <Icons.User /> },
  ]

  return (
    <>
      <div className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 bg-[#050505] px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-[#22a05e]/10 border border-[#22a05e]/30 text-[#22a05e] rounded-lg">
              <Icons.Dumbbell />
            </span>
            <div>
              <h1 className="text-xs font-black tracking-widest text-zinc-300">
                FORGE SYSTEM
              </h1>
              <p className="text-[9px] font-mono text-zinc-500 uppercase font-bold">
                V3.0 PREMIUM
              </p>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-300 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-[#58c98b]"
          >
            <Icons.LogOut />
            <span className="font-mono text-[10px]">{signingOut ? "SAINDO…" : "SAIR"}</span>
          </button>
        </div>

        <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 gap-0.5 border-t border-zinc-800 bg-zinc-950 px-[max(0.25rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:static md:rounded-xl md:border md:p-1">
          {navigation.map(({ label, path, active, icon }) => <button key={path} type="button" onClick={() => navigate(path)} aria-current={active ? "page" : undefined}
            className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-sm font-bold focus-visible:outline-2 focus-visible:outline-[#58c98b] md:min-h-11 md:flex-row md:gap-2 ${active ? "bg-[#22a05e]/10 text-[#58c98b]" : "text-zinc-400 hover:bg-zinc-900"}`}>
            <span aria-hidden="true">{icon}</span>{label}
          </button>)}
        </nav>
        {workout && <nav aria-label="Treinos" className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
          {[["/", "Executar treino"], ["/fichas", "Fichas"]].map(([path, label]) => <button key={path} className={`${tabStyle} ${location.pathname === path ? "bg-[#22a05e] text-black" : "text-zinc-300"}`} aria-current={location.pathname === path ? "page" : undefined} onClick={() => navigate(path)}>{label}</button>)}
        </nav>}
        {evolution && <nav aria-label="Áreas de evolução" className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
          {[["/evolucao", "Desempenho"], ["/peso", "Peso corporal"], ["/metas", "Metas"]].map(([path, label]) => {
            const selected = location.pathname === path || (path === "/evolucao" && location.pathname === "/historico")
            return <button key={path} className={`${tabStyle} px-1 ${selected ? "bg-[#22a05e] text-black" : "text-zinc-300"}`} aria-current={selected ? "page" : undefined} onClick={() => navigate(path)}>{label}</button>
          })}
        </nav>}
        {activeTab === "inicio" && <section className="space-y-4">
          <div><h2 className="break-words text-xl font-black text-white">Olá, {user.name}</h2><p className="mt-1 text-sm text-zinc-400">Continue de onde parou ou acompanhe seus resultados.</p></div>
          <div className="grid gap-2 sm:grid-cols-3">
            {[["/", "Treino", activeCycle?.name || "Acesse sua ficha"], ["/historico", "Histórico", "Consulte os treinos registrados"], ["/metas", "Metas", "Acompanhe seus objetivos"]].map(([path, label, description]) =>
              <button key={path} onClick={() => navigate(path)} className="min-h-16 min-w-0 break-words rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-left focus-visible:outline-2 focus-visible:outline-[#58c98b]">
                <span className="block font-bold text-[#58c98b]">{label}</span><span className="text-sm text-zinc-300">{description}</span>
              </button>)}
          </div>
        </section>}
        {activeTab === "peso" && <BodyEvolution key={user.id} userId={user.id} />}
        {activeTab === "metas" && <PersonalGoals key={user.id} userId={user.id} cycles={cycles} sessions={workoutHistory} trainingReady={dataReady.training} />}
        {linkError && <p role="alert" className="rounded-xl border border-red-500/30 p-3 text-sm text-red-300">{linkError}</p>}
        {showPrimary && dataStatus[section] !== "ready" && trainingStatusVisible && (
          <div className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4 text-sm text-zinc-300">
            {dataStatus[section] === "loading" ? (
              <p role="status">{dataReady[section] ? "Atualizando…" : section === "feed" ? "Carregando publicações…" : "Carregando fichas e treinos…"}</p>
            ) : (
              <>
                <p role="alert">{section === "feed" ? "Não foi possível carregar as publicações." : "Não foi possível carregar fichas e treinos."} {dataReady[section] && "Os últimos dados carregados continuam disponíveis."}</p>
                <button type="button" className="mt-2 min-h-11 rounded-xl bg-zinc-900 px-4 font-bold text-zinc-100" onClick={() => loadUserData(user.id)}>Tentar novamente</button>
              </>
            )}
          </div>
        )}
        {showPrimary && !trainingStatusVisible && activeTab !== "peso" && (
          <div className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4 text-sm text-zinc-300">
            <p>Página não encontrada.</p>
            <button type="button" className="min-h-11 font-bold text-[#58c98b]" onClick={() => navigate("/", { replace: true })}>Voltar para Treinar</button>
          </div>
        )}
        {/* TAB: HOJE (Treino) */}
        {showSection &&
          activeTab === "hoje" &&
          !currentDay && (
            <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-8 text-center">
              <div className="mx-auto mb-3 h-10 w-10 rounded-xl bg-[#22a05e]/10 text-[#22a05e] flex items-center justify-center">
                <Icons.Clipboard />
              </div>
              <h2 className="text-sm font-bold text-white">
                Crie sua primeira ficha
              </h2>
              <p className="text-xs text-zinc-500 mt-1 mb-4">
                Você precisa de uma ficha ativa para iniciar um treino.
              </p>
              <button
                type="button"
                onClick={() => navigate("/fichas")}
                className="bg-[#22a05e] text-black px-4 py-2.5 rounded-xl text-[10px] font-black uppercase"
              >
                Gerenciar fichas
              </button>
            </div>
          )}

        {showSection &&
          activeTab === "hoje" &&
          currentDay && (
            <div className="flex flex-col gap-4">
              <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-2xl">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <span className="text-[9px] font-mono text-[#22a05e] uppercase block">
                      Ficha Ativa
                    </span>
                    <h3 className="text-xs font-black text-white">
                      {activeCycle?.name}
                    </h3>
                  </div>
                </div>

                <div className="bg-zinc-900/60 p-2.5 rounded-xl border border-zinc-850 mb-3">
                  <div className="flex justify-between text-[10px] font-mono mb-1 text-zinc-400">
                    <span>Progresso</span>
                    <span className="text-[#22a05e] font-bold">
                      {progress.done}/{progress.total} ({progress.percent}%)
                    </span>
                  </div>
                  <div className="w-full bg-zinc-950 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-[#22a05e] h-full rounded-full transition-all"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[9px] text-zinc-500 block mb-0.5">
                      Semana
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          setCurrentWeek((w) => Math.max(1, w - 1))
                        }
                        aria-label="Semana anterior"
                        className="min-h-11 min-w-11 rounded border border-zinc-800 bg-zinc-900 text-zinc-300 focus-visible:outline-[#58c98b]"
                      >
                        ‹
                      </button>
                      <span className="flex-1 text-center font-bold text-zinc-200 font-mono py-1 bg-zinc-900 rounded">
                        S{currentWeek}
                      </span>
                      <button
                        onClick={() =>
                          setCurrentWeek((w) =>
                            Math.min(activeCycle?.weeks || 8, w + 1),
                          )
                        }
                        aria-label="Próxima semana"
                        className="min-h-11 min-w-11 rounded border border-zinc-800 bg-zinc-900 text-zinc-300 focus-visible:outline-[#58c98b]"
                      >
                        ›
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[9px] text-zinc-500 block mb-0.5">
                      Treino
                    </span>
                    <select
                      value={currentDayId}
                      onChange={(e) => setCurrentDayId(e.target.value)}
                      aria-label="Divisão do treino"
                      className="min-h-11 w-full rounded border border-zinc-800 bg-zinc-900 px-2 text-base font-bold text-zinc-300 focus-visible:outline-[#58c98b]"
                    >
                      {activeCycle?.days.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <WorkoutTracker
                key={`${activeCycle.id}-${currentDay.id}-${currentWeek}`}
                user={user}
                cycle={activeCycle}
                day={currentDay}
                week={currentWeek}
                activeSession={
                  sessions[sessionKey]?.status === "in_progress"
                    ? sessions[sessionKey]
                    : undefined
                }
                onSessionChanged={() => loadUserData(user.id)}
                onCompleted={handleWorkoutCompleted}
              />
            </div>
          )}

        {showSection &&
          activeTab === "evolucao" && (
            <EvolutionDashboard
              sessions={workoutHistory}
              onDelete={deleteWorkout}
              view={location.pathname === "/historico" ? "history" : "evolution"}
              onViewChange={(view) => navigate(view === "history" ? "/historico" : "/evolucao")}
            />
          )}

        {showSection && activeTab === "fichas" && (
          <WorkoutPlans
            plans={cycles}
            activePlanId={activeCycleId}
            saving={savingPlan}
            onSave={savePlan}
            onActivate={activatePlan}
            onDelete={deletePlan}
          />
        )}

        {/* TAB: FEED */}
        {showSection && activeTab === "feed" && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-white uppercase font-mono">
                  Feed do Club
                </h2>
                <p className="text-[10px] text-zinc-500">
                  Partilha de superação
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/search", { state: { from: "/feed" } })}
                className="min-h-11 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm font-bold text-zinc-300 hover:text-[#58c98b]"
              >
                BUSCAR PERFIS
              </button>
            </div>

            {posts.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-8 text-center">
                <p className="text-zinc-600 text-sm">
                  Nenhum post ainda. Complete um treino para publicar!
                </p>
              </div>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={user}
                  onPostUpdated={(updated) =>
                    setPosts((current) =>
                      current.map((item) =>
                        item.id === updated.id ? updated : item,
                      ),
                    )
                  }
                  onDeleted={(postId) =>
                    setPosts((current) =>
                      current.filter((item) => item.id !== postId),
                    )
                  }
                  onOpen={() =>
                    navigate(`/post/${post.id}`, { state: { from: "/feed" } })
                  }
                  onOpenAuthor={() =>
                    navigate(`/profile/${post.user_tag.replace(/^@/, "")}`, { state: { from: "/feed" } })
                  }
                />
              ))
            )}
          </div>
        )}

        {/* PERFIL INDIVIDUAL */}
        {profileUsername && (
          <ProfilePage
            key={profileUsername}
            username={profileUsername}
            currentUser={user}
            onCurrentUserUpdated={setUser}
            onBack={() => navigate(origin || "/")}
            onFollowingChanged={() => {
              setDataStatus((state) => ({ ...state, feed: "loading" }))
              void loadFeed(user.id, request.current)
            }}
            onPostUpdated={(updated) =>
              setPosts((current) =>
                current.map((item) =>
                  item.id === updated.id ? updated : item,
                ),
              )
            }
          />
        )}

        {isSearch && (
          <ProfileSearch currentUser={user} onBack={() => navigate(origin || "/feed")} />
        )}

        {postId && (
          <PostDetail
            key={postId}
            postId={postId}
            currentUser={user}
            onBack={(post) => {
              navigate(
                origin ||
                  (post ? `/profile/${post.user_tag.replace(/^@/, "")}` : "/"),
              )
            }}
            onDeleted={(deletedId, post) => {
              setPosts((current) =>
                current.filter((item) => item.id !== deletedId),
              )
              navigate(origin || `/profile/${post.user_tag.replace(/^@/, "")}`, { replace: true })
            }}
            onPostUpdated={(updated) =>
              setPosts((current) =>
                current.map((item) =>
                  item.id === updated.id ? updated : item,
                ),
              )
            }
          />
        )}

      </div>
    </>
  )
}
