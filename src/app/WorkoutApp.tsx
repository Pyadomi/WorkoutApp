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
import { loadExplorePosts, loadFeedPosts } from "./social"
import { toast } from "sonner"
import { WorkoutPlans } from "./components/WorkoutPlans"
import { RestBar, WorkoutTracker } from "./components/WorkoutTracker"
import { WorkoutShareDialog } from "./components/ShareDialogs"
import { EvolutionDashboard } from "./components/EvolutionDashboard"
import { BodyEvolution, PersonalGoals } from "./components/BodyEvolution"
import { ChevronDown, CircleUserRound, Dumbbell, Folder, FolderKanban, History, Home, LogOut, Plus, Search, SquarePen, TrendingUp } from "lucide-react"
import { ForgeHeader, WeekStrip, iconButton, panel, tabButton, tabColor, whiteButton } from "./components/ForgeShell"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./components/ui/dialog"
import { completedSessions, sessionDate, startOfWeek, workoutStreakCount } from "./workoutAnalytics"
import { loadEvolution, type WeighIn } from "./bodyEvolution"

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
  const [explorePosts, setExplorePosts] = useState<Post[]>([])
  const [exploreStatus, setExploreStatus] = useState("loading")
  const [feedView, setFeedView] = useState("explorar")
  const [selectedDate, setSelectedDate] = useState(() => new Date().toDateString())
  const [restDeadline, setRestDeadline] = useState(0)
  const [sessionExpanded, setSessionExpanded] = useState(false)
  const [workoutToShare, setWorkoutToShare] = useState<Session | null>(null)
  const historyButton = useRef<HTMLButtonElement>(null)
  const [compose, setCompose] = useState(false)
  const [caption, setCaption] = useState("")
  const [postPhoto, setPostPhoto] = useState<File | null>(null)
  const [shareSessionId, setShareSessionId] = useState("")
  const [publishing, setPublishing] = useState(false)
  const [summaryWeighIns, setSummaryWeighIns] = useState<{ userId: string; rows: WeighIn[] } | null>(null)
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
    setExplorePosts([])
    setExploreStatus("loading")
    setRestDeadline(0)
    setWorkoutToShare(null)
    setCompose(false)
    setCaption("")
    setPostPhoto(null)
    setShareSessionId("")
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

  useEffect(() => {
    let active = true
    setSummaryWeighIns(null)
    if (authId && location.pathname === "/evolucao") {
      void loadEvolution<WeighIn>("body_weigh_ins", authId, ["recorded_on", "created_at", "id"]).then(
        (rows) => { if (active) setSummaryWeighIns({ userId: authId, rows }) },
        () => {},
      )
    }
    return () => { active = false }
  }, [authId, location.pathname])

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
    await Promise.all([loadTraining(userId, ticket), loadFeed(userId, ticket), loadExplore(userId, ticket)])
  }

  const loadExplore = async (userId: string, ticket: number) => {
    setExploreStatus("loading")
    try {
      const next = await loadExplorePosts(userId)
      if (ticket !== request.current) return
      setExplorePosts(next)
      setExploreStatus("ready")
    } catch {
      if (ticket === request.current) setExploreStatus("error")
    }
  }

  const syncPost = (updated: Post) => {
    const update = (current: Post[]) => current.map((item) => item.id === updated.id ? updated : item)
    setPosts(update)
    setExplorePosts(update)
  }
  const removePost = (id: string) => {
    const remove = (current: Post[]) => current.filter((item) => item.id !== id)
    setPosts(remove)
    setExplorePosts(remove)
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
    customCaption?: string,
  ) => {
    if (!user) return false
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
        caption: customCaption ?? "Mais uma sessão finalizada!",
        photo: photoUrl,
      })
      if (postError) throw postError
      if (photoFailed) toast.warning("Treino salvo e publicado sem foto. Você pode adicionar a foto ao editar a publicação.")
      else toast.success(customCaption === undefined ? "Treino salvo no histórico e publicado" : "Treino publicado")
      return true
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("forge-photos").remove([uploadedPath])
      console.error("Error publishing completed workout:", error)
      toast.error(customCaption === undefined ? "Treino salvo; não foi possível publicar no feed" : "Não foi possível publicar o treino")
      return false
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

  if (location.pathname === "/feed") return <Navigate to="/inicio" replace />

  const feedScreen = activeTab === "inicio"
  const section = feedScreen ? "feed" : "training"
  const showPrimary = !profileUsername && !postId && !isSearch
  const showSection = showPrimary && dataReady[section]
  const origin = (location.state as { from?: string } | null)?.from
  const evolution = ["/evolucao", "/historico", "/peso", "/metas"].includes(location.pathname)
  const workout = activeTab === "hoje" || activeTab === "fichas"
  const trainingStatusVisible = ["hoje", "fichas", "evolucao", "metas"].includes(activeTab)
  const completed = completedSessions(workoutHistory)
  const today = new Date()
  const consistency = dataReady.training ? workoutStreakCount(workoutHistory, today) : null
  const start = startOfWeek(today)
  if (today.getDay() !== 0) start.setDate(start.getDate() - 1)
  else start.setDate(start.getDate() + 6)
  const weekDates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start)
    date.setDate(date.getDate() + index)
    return date
  })
  const calendarEntries = completed.filter((item) => sessionDate(item).toDateString() === selectedDate)
  const tab = feedView
  const followed = posts.filter((post) => post.user_id !== user.id)
  const entries = tab === "explorar" ? explorePosts : followed
  const status = tab === "explorar" ? exploreStatus : dataStatus.feed
  const selectedPlan = (location.state as { editPlan?: string } | null)?.editPlan
  // React 18 forwards inert as a string attribute.
  const inert = sessionExpanded ? ("" as unknown as boolean) : undefined
  const fab = `fixed right-[max(1rem,calc((100vw-25.5rem)/2))] ${restDeadline > 0 ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(5.6rem+env(safe-area-inset-bottom))]"} z-20 grid size-14 place-items-center rounded-full bg-forge-accent text-white shadow-lg`
  const openPlans = (editPlan?: string) => navigate("/fichas", { state: { from: location.pathname, editPlan } })
  const headerTitle = profileUsername ? "Perfil" : isSearch ? "Buscar perfis" : postId ? "Publicação" : workout ? "Treinos" : evolution ? "Evolução" : "Início"
  const navigation = [
    { label: "Início", path: "/inicio", active: activeTab === "inicio", icon: <Home size={18} /> },
    { label: "Treinos", path: "/", active: workout, icon: <Dumbbell size={18} /> },
    { label: "Evolução", path: "/evolucao", active: evolution, icon: <TrendingUp size={18} /> },
    { label: "Perfil", path: `/profile/${user.username}`, active: !!profileUsername, icon: <CircleUserRound size={18} /> },
  ]

  return (
    <>
      <div className={`mx-auto flex min-h-dvh max-w-[28rem] flex-col bg-forge-bg pb-[calc(10rem+env(safe-area-inset-bottom))] sm:border-x sm:border-forge-border ${evolution ? "" : "pt-[env(safe-area-inset-top)]"}`}>
        <div inert={inert} className={evolution ? "sticky top-0 z-20 bg-forge-bg pt-[env(safe-area-inset-top)]" : undefined}>
          <ForgeHeader title={headerTitle} count={consistency} action={
            workout ? <>
              <button ref={historyButton} className={iconButton} aria-label="Histórico de treinos" onClick={() => navigate("/historico")}><History size={19} /></button>
              <button className={iconButton} aria-label="Minhas fichas" onClick={() => openPlans()}><FolderKanban size={19} /></button>
            </> : feedScreen ? <button className={iconButton} aria-label="Buscar perfis" onClick={() => navigate("/search", { state: { from: location.pathname } })}><Search size={20} /></button>
              : evolution ? <button className="min-h-11 px-2 text-sm font-bold text-forge-positive" onClick={() => navigate("/peso", { state: { newWeight: Date.now() } })}>+ Peso</button>
              : profileUsername?.toLowerCase() === user.username.toLowerCase() ? <button onClick={handleSignOut} disabled={signingOut} className="flex min-h-11 items-center gap-1 text-sm font-bold text-forge-muted"><LogOut size={16} /> {signingOut ? "Saindo…" : "Sair"}</button> : null} />
          {evolution && <nav aria-label="Áreas de evolução" className="grid grid-cols-4 border-b border-forge-border">
            {[["/evolucao", "Resumo"], ["/historico", "Histórico"], ["/peso", "Peso"], ["/metas", "Metas"]].map(([path, label]) => {
              const selected = location.pathname === path
              return <button key={path} type="button" className={`${tabButton} ${selected ? "border-forge-positive text-forge-positive hover:text-forge-positive" : tabColor(false)}`} aria-current={selected ? "page" : undefined} onClick={() => navigate(path)}>{label}</button>
            })}
          </nav>}
        </div>
        <nav inert={inert} aria-label="Navegação principal" className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 grid w-[calc(100%-1.5rem)] max-w-[26.5rem] -translate-x-1/2 grid-cols-4 items-center rounded-full border border-forge-border bg-forge-card/95 p-1.5 shadow-xl backdrop-blur-xl">
          {navigation.map(({ label, path, active, icon }) => <button key={path} type="button" onClick={() => navigate(path)} aria-current={active ? "page" : undefined}
            className={`flex min-h-13 min-w-0 flex-col items-center justify-center gap-1 rounded-full text-xs font-bold ${active ? "bg-forge-pill text-white" : "text-forge-muted hover:bg-forge-pill"}`}>
            <span aria-hidden="true">{icon}</span>{label}
          </button>)}
        </nav>
        {feedScreen && <nav aria-label="Categorias de publicações" className="grid grid-cols-2 border-b border-forge-border">
          {[["explorar", "Explorar"], ["seguindo", "Seguindo"]].map(([key, label]) => <button key={key} aria-pressed={tab === key} className={`${tabButton} ${tabColor(tab === key)}`} onClick={() => {
            setFeedView(key)
          }}>{label}</button>)}
        </nav>}
        <main className={`min-w-0 space-y-4 ${feedScreen ? "" : "px-4 pt-3"}`}>
        {activeTab === "peso" && <BodyEvolution key={user.id} userId={user.id} openRequest={(location.state as { newWeight?: number } | null)?.newWeight} />}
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
        {showPrimary && !trainingStatusVisible && !feedScreen && activeTab !== "peso" && (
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
                className={whiteButton}
              >
                Gerenciar fichas
              </button>
            </div>
          )}

        {showSection &&
          activeTab === "hoje" &&
          currentDay && (
            <div className="flex flex-col gap-4">
              <div inert={inert} className="space-y-4">
                <WeekStrip dates={weekDates} selected={selectedDate} onSelect={(date) => {
                  setSelectedDate(date)
                  const entry = completed.find((item) => item.cycle_id === activeCycleId &&
                    sessionDate(item).toDateString() === date && activeCycle.days.some((day) => day.id === item.day_id))
                  if (entry?.day_id) {
                    setCurrentDayId(entry.day_id)
                    setCurrentWeek(Math.min(entry.week, activeCycle.weeks))
                  }
                }} />
                {selectedDate !== today.toDateString() && <p role="status" className="text-sm text-forge-muted">{calendarEntries.length ? `Registrado no dia: ${calendarEntries.map((item) => item.day_name_snapshot).join(", ")}` : "Nenhum treino registrado neste dia."}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold tracking-tight">Meus treinos</h2>
                  <select aria-label="Semana do ciclo" value={currentWeek} onChange={(event) => setCurrentWeek(Number(event.target.value))} className="min-h-11 rounded-full border border-forge-border bg-forge-card px-2 text-sm font-bold">
                    {Array.from({ length: activeCycle.weeks }, (_, index) => <option key={index} value={index + 1}>S{index + 1}</option>)}
                  </select>
                  <button onClick={() => openPlans()} className="ml-auto flex min-h-11 min-w-0 max-w-[47%] items-center gap-2 rounded-full border border-forge-border bg-forge-card px-3 text-sm font-bold">
                    <Folder size={15} className="shrink-0 text-forge-muted" /><span className="truncate">{activeCycle.name}</span><ChevronDown size={14} className="shrink-0 text-forge-muted" />
                  </button>
                </div>
                <div aria-label="Divisões da ficha" className="flex gap-1 overflow-x-auto rounded-2xl border border-forge-border bg-forge-surface p-1">
                  {activeCycle.days.map((day) => <button key={day.id} aria-pressed={currentDay.id === day.id} onClick={() => setCurrentDayId(day.id)} className={`min-h-11 flex-1 rounded-xl px-3 text-sm font-bold whitespace-nowrap ${currentDay.id === day.id ? "bg-white text-black" : "text-forge-muted hover:text-white"}`}>{day.name}</button>)}
                </div>
              </div>

              <WorkoutTracker
                key={`${activeCycle.id}-${currentDay.id}-${currentWeek}`}
                user={user}
                cycle={activeCycle}
                day={currentDay}
                week={currentWeek}
                history={workoutHistory}
                onEditPlan={() => openPlans(activeCycle.id)}
                onExpandedChange={setSessionExpanded}
                onRestChange={setRestDeadline}
                activeSession={
                  sessions[sessionKey]?.status === "in_progress"
                    ? sessions[sessionKey]
                    : undefined
                }
                onSessionChanged={() => loadUserData(user.id)}
                onCompleted={async (session, photo) => {
                  setWorkoutToShare(session)
                  await handleWorkoutCompleted(session, photo)
                }}
              />
              <p className="text-sm text-forge-muted">Progresso da ficha: {progress.done}/{progress.total} ({progress.percent}%)</p>
              {!sessionExpanded && <button aria-label="Editar ficha e adicionar exercícios" onClick={() => openPlans(activeCycle.id)} className={fab}><Plus /></button>}
            </div>
          )}

        {showSection &&
          activeTab === "evolucao" && (
            <EvolutionDashboard
              sessions={workoutHistory}
              onDelete={deleteWorkout}
              view={location.pathname === "/historico" ? "history" : "evolution"}
              weighIns={summaryWeighIns?.userId === user.id ? summaryWeighIns.rows : null}
            />
          )}

        {showSection && activeTab === "fichas" && (
          <Dialog open onOpenChange={(open) => { if (!open) navigate(origin === "/" ? origin : "/") }}>
          <DialogContent>
            <DialogTitle>Minhas fichas</DialogTitle>
            <DialogDescription>Selecione, edite ou crie um planejamento.</DialogDescription>
            <WorkoutPlans
            plans={cycles}
            activePlanId={activeCycleId}
            initialEditPlan={selectedPlan}
            saving={savingPlan}
            onSave={savePlan}
            onActivate={async (id) => { const ok = await activatePlan(id); if (ok) navigate("/"); return ok }}
            onDelete={deletePlan}
          />
          </DialogContent>
          </Dialog>
        )}

        {/* TAB: FEED */}
        {feedScreen && (
          <>
            {status !== "ready" && !entries.length ? <div className={`${panel} m-4 p-4 text-sm text-forge-muted`}>{status === "loading" ? <p role="status">Carregando publicações…</p> : <><p role="alert">Não foi possível carregar as publicações.</p><button className="min-h-11 font-bold text-white" onClick={() => loadUserData(user.id)}>Tentar novamente</button></>}</div>
              : !entries.length ? <div className={`${panel} m-4 p-5 text-sm text-forge-muted`}>{tab === "seguindo" ? "Ainda não há publicações neste feed. Busque perfis para encontrar atletas." : "Ainda não há publicações para explorar."}</div>
              : <div className="divide-y divide-forge-border">{entries.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={user}
                  feed
                  onPostUpdated={syncPost}
                  onDeleted={removePost}
                  onOpen={() =>
                    navigate(`/post/${post.id}`, { state: { from: location.pathname } })
                  }
                  onOpenAuthor={() =>
                    navigate(`/profile/${post.user_tag.replace(/^@/, "")}`, { state: { from: location.pathname } })
                  }
                />
              ))}</div>}
            <button type="button" aria-label="Criar publicação" onClick={() => setCompose(true)} className={fab}><SquarePen size={23} /></button>
            <Dialog open={compose} onOpenChange={(open) => { if (!publishing) setCompose(open) }}>
              <DialogContent>
                <DialogTitle>Nova publicação</DialogTitle>
                <DialogDescription>Compartilhe um treino concluído no feed.</DialogDescription>
                {completed.length ? <form className="space-y-3" onSubmit={async (event) => {
                  event.preventDefault()
                  const selected = completed.find((item) => item.id === shareSessionId)
                  if (publishing || !selected || !caption.trim()) return
                  setPublishing(true)
                  try {
                    if (await handleWorkoutCompleted(selected, postPhoto, caption.trim())) {
                      setCompose(false); setCaption(""); setShareSessionId(""); setPostPhoto(null)
                      await Promise.all([loadExplore(user.id, request.current), loadFeed(user.id, request.current)])
                    }
                  } finally { setPublishing(false) }
                }}>
                  <label className="grid gap-1 text-sm">Legenda<textarea required maxLength={2000} value={caption} onChange={(event) => setCaption(event.target.value)} className="min-h-20 rounded-2xl border border-forge-border bg-forge-surface p-3 text-sm" /></label>
                  <label className="grid gap-1 text-sm">Treino<select required value={shareSessionId} onChange={(event) => setShareSessionId(event.target.value)} className="min-h-11 min-w-0 rounded-2xl border border-forge-border bg-forge-surface px-3 text-sm"><option value="">Selecione um treino</option>{completed.map((item) => <option key={item.id} value={item.id}>{item.day_name_snapshot} · {sessionDate(item).toLocaleDateString("pt-BR")}</option>)}</select></label>
                  <label className="grid gap-1 text-sm">Foto opcional<input type="file" accept="image/jpeg,image/png,image/webp" className="min-h-11 min-w-0 rounded-xl border border-forge-border bg-forge-surface p-2 text-sm" onChange={(event) => {
                    const file = event.target.files?.[0] ?? null
                    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
                      toast.error("Use uma imagem JPG, PNG ou WebP de até 5 MB")
                      event.target.value = ""
                      setPostPhoto(null)
                    } else setPostPhoto(file)
                  }} /></label>
                  <button disabled={publishing} className={`${whiteButton} w-full`}>{publishing ? "Publicando…" : "Publicar treino"}</button>
                </form> : <p className="text-sm text-forge-muted">{dataReady.training ? "Conclua um treino antes de publicar." : "O histórico ainda não está disponível."}</p>}
              </DialogContent>
            </Dialog>
          </>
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
            workoutCount={dataReady.training ? completed.length : undefined}
            onPostUpdated={syncPost}
            onPostDeleted={removePost}
          />
        )}

        {isSearch && <Dialog open onOpenChange={(open) => { if (!open) navigate(origin || "/inicio") }}>
          <DialogContent><DialogTitle>Buscar atletas</DialogTitle><DialogDescription>Encontre perfis por nome ou nome de usuário.</DialogDescription>
            <ProfileSearch currentUser={user} />
          </DialogContent>
        </Dialog>}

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
              removePost(deletedId)
              navigate(origin || `/profile/${post.user_tag.replace(/^@/, "")}`, { replace: true })
            }}
            onPostUpdated={syncPost}
          />
        )}

        </main>
        <RestBar deadline={restDeadline} onChange={setRestDeadline} expanded={sessionExpanded} />
        {workout && workoutToShare?.user_id === user.id && (
          <WorkoutShareDialog
            session={workoutToShare}
            onClose={() => setWorkoutToShare(null)}
            onReturnFocus={() => historyButton.current?.focus()}
          />
        )}
      </div>
    </>
  )
}
