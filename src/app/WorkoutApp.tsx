import { useState, useEffect } from "react"
import { useLocation, useNavigate, useParams } from "react-router"
import { Auth } from "./components/Auth"
import { ProfilePage } from "./components/ProfilePage"
import { PostCard } from "./components/PostCard"
import { PostDetail } from "./components/PostDetail"
import { ProfileSearch } from "./components/ProfileSearch"
import { supabase, getCurrentUser, signOut } from "./supabaseClient"
import { Icons } from "./components/Icons"
import { User, Cycle, Session, Post } from "./types"
import { loadFeedPosts } from "./social"
import { toast, Toaster } from "sonner"
import { WorkoutPlans } from "./components/WorkoutPlans"
import { WorkoutTracker } from "./components/WorkoutTracker"
import { EvolutionDashboard } from "./components/EvolutionDashboard"

export default function WorkoutApp() {
  const navigate = useNavigate()
  const location = useLocation()
  const { username: profileUsername, postId } = useParams()
  const isSearch = location.pathname === "/search"
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState("hoje")

  // Estados do app
  const [cycles, setCycles] = useState<Cycle[]>([])
  const [activeCycleId, setActiveCycleId] = useState<string>("")
  const [currentWeek, setCurrentWeek] = useState(1)
  const [currentDayId, setCurrentDayId] = useState("")
  const [sessions, setSessions] = useState<Record<string, Session>>({})
  const [workoutHistory, setWorkoutHistory] = useState<Session[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [savingPlan, setSavingPlan] = useState(false)

  // Verificar autenticação ao carregar
  useEffect(() => {
    checkUser()

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (session?.user) {
          await loadUserProfile(session.user.id)
        } else {
          setUser(null)
        }
      },
    )

    return () => {
      authListener?.subscription.unsubscribe()
    }
  }, [])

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

  const checkUser = async () => {
    try {
      const authUser = await getCurrentUser()
      if (authUser) {
        await loadUserProfile(authUser.id)
      }
    } catch (error) {
      console.error("Error checking user:", error)
    } finally {
      setLoading(false)
    }
  }

  const loadUserProfile = async (userId: string) => {
    try {
      const { data: profile, error } = await supabase
        .from("users")
        .select("id,name,username,bio,avatar,created_at")
        .eq("id", userId)
        .maybeSingle()

      if (error) {
        throw error
      }

      if (!profile) {
        throw new Error(
          "Perfil não encontrado. Execute novamente o script SUPABASE_SETUP.sql.",
        )
      }

      setUser(profile as User)
      await loadUserData(userId)
    } catch (error) {
      console.error("Error loading profile:", error)
      toast.error("Erro ao carregar perfil. Configure o banco de dados!")
    }
  }

  const loadUserData = async (userId: string) => {
    try {
      const { data: userCycles, error: cyclesError } = await supabase
        .from("cycles")
        .select("*")
        .eq("user_id", userId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })

      if (cyclesError) {
        console.error("Cycles error:", cyclesError)
        toast.error("Execute o script SQL no Supabase!")
        return
      }

      const loadedCycles = userCycles as Cycle[] || []
      const selectedCycle =
        loadedCycles.find((cycle) => cycle.is_active) || loadedCycles[0]
      setCycles(loadedCycles)
      setActiveCycleId(selectedCycle?.id || "")

      const { data: userSessions, error: sessionsError } = await supabase
        .from("sessions")
        .select("*, session_exercises(*, session_sets(*))")
        .eq("user_id", userId)
        .order("started_at", { ascending: false })
      if (sessionsError) throw sessionsError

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

      setPosts(await loadFeedPosts(userId))
    } catch (error) {
      console.error("Error loading user data:", error)
    }
  }

  const handleAuthSuccess = async () => {
    const authUser = await getCurrentUser()
    if (authUser) {
      await loadUserProfile(authUser.id)
    }
  }

  const handleSignOut = async () => {
    await signOut()
    setUser(null)
    setCycles([])
    setSessions({})
    setWorkoutHistory([])
    setPosts([])
    navigate("/")
  }

  const savePlan = async (plan: Cycle) => {
    if (!user) return false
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
      toast.error("Não foi possível salvar a ficha. Execute o SQL atualizado.")
      return false
    } finally {
      setSavingPlan(false)
    }
  }

  const activatePlan = async (planId: string) => {
    if (!user || planId === activeCycleId) return true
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
      toast.error("Não foi possível ativar a ficha. Execute o SQL atualizado.")
      return false
    } finally {
      setSavingPlan(false)
    }
  }

  const deletePlan = async (planId: string) => {
    if (!user) return false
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
      const { error } = await supabase
        .from("cycles")
        .delete()
        .eq("id", planId)
        .eq("user_id", user.id)
      if (error) throw error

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
      return false
    } finally {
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
    try {
      let photoUrl = ""
      if (photoFile) {
        if (photoFile.size > 5 * 1024 * 1024) {
          toast.error("O treino foi salvo, mas a foto excede 5 MB")
        } else {
          const extension =
            photoFile.name.split(".").pop()?.toLowerCase() || "jpg"
          const path = `${user.id}/${crypto.randomUUID()}.${extension}`
          const { error: uploadError } = await supabase.storage
            .from("forge-photos")
            .upload(path, photoFile, { contentType: photoFile.type })
          if (uploadError) throw uploadError
          photoUrl = supabase.storage.from("forge-photos").getPublicUrl(path)
            .data.publicUrl
        }
      }
      const { error: postError } = await supabase.from("posts").insert({
        user_id: user.id,
        user_avatar: user.avatar || "",
        user_name: user.name,
        user_tag: `@${user.username}`,
        date: "Agora",
        workout_name: `${session.day_name_snapshot} (Semana ${session.week})`,
        caption: session.notes || "Mais uma sessão finalizada!",
        photo: photoUrl,
      })
      if (postError) throw postError
      toast.success("Treino salvo no histórico e publicado")
    } catch (error) {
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#22a05e] mx-auto mb-4"></div>
          <p className="text-zinc-500 text-sm font-mono">Carregando...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Auth onAuthSuccess={handleAuthSuccess} />
  }

  return (
    <>
      <Toaster position="top-center" />
      <div className="min-h-screen flex flex-col gap-4 max-w-md mx-auto bg-[#050505] pb-24 px-4 pt-3">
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
            className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-xl text-zinc-400 hover:text-red-400 transition text-xs"
          >
            <Icons.LogOut />
            <span className="font-mono text-[10px]">SAIR</span>
          </button>
        </div>

        {/* TAB: HOJE (Treino) */}
        {!profileUsername &&
          !postId &&
          !isSearch &&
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
                onClick={() => setActiveTab("fichas")}
                className="bg-[#22a05e] text-black px-4 py-2.5 rounded-xl text-[10px] font-black uppercase"
              >
                Gerenciar fichas
              </button>
            </div>
          )}

        {!profileUsername &&
          !postId &&
          !isSearch &&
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
                        className="p-1 bg-zinc-900 border border-zinc-850 rounded text-zinc-400"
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
                        className="p-1 bg-zinc-900 border border-zinc-850 rounded text-zinc-400"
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
                      className="w-full bg-zinc-900 text-zinc-300 font-bold border border-zinc-850 rounded text-xs py-1.5 px-2 focus:outline-none"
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

        {!profileUsername &&
          !postId &&
          !isSearch &&
          activeTab === "evolucao" && (
            <EvolutionDashboard
              sessions={workoutHistory}
              onDelete={deleteWorkout}
            />
          )}

        {!profileUsername && !postId && !isSearch && activeTab === "fichas" && (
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
        {activeTab === "feed" && !profileUsername && !postId && !isSearch && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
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
                onClick={() => navigate("/search")}
                className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-[10px] font-black text-zinc-300 transition hover:border-[#22a05e]/40 hover:text-[#22a05e]"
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
                    navigate(`/post/${post.id}`, { state: { from: "/" } })
                  }
                  onOpenAuthor={() =>
                    navigate(`/profile/${post.user_tag.replace(/^@/, "")}`)
                  }
                />
              ))
            )}
          </div>
        )}

        {/* PERFIL INDIVIDUAL */}
        {profileUsername && (
          <ProfilePage
            username={profileUsername}
            currentUser={user}
            onCurrentUserUpdated={setUser}
            onBack={() => navigate("/")}
            onFollowingChanged={async () => {
              try {
                setPosts(await loadFeedPosts(user.id))
              } catch (error) {
                console.error("Error refreshing feed after follow:", error)
              }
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
          <ProfileSearch currentUser={user} onBack={() => navigate("/")} />
        )}

        {postId && (
          <PostDetail
            postId={postId}
            currentUser={user}
            onBack={(post) => {
              const origin = (location.state as { from?: string } | null)?.from
              navigate(
                origin ||
                  (post ? `/profile/${post.user_tag.replace(/^@/, "")}` : "/"),
              )
            }}
            onDeleted={(deletedId, post) => {
              setPosts((current) =>
                current.filter((item) => item.id !== deletedId),
              )
              navigate(`/profile/${post.user_tag.replace(/^@/, "")}`)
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

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-zinc-950/95 border-t border-zinc-900 py-3.5 px-4 flex justify-between items-center z-40 backdrop-blur-md">
          <button
            onClick={() => {
              navigate("/")
              setActiveTab("hoje")
            }}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "hoje" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Dumbbell />
            <span className="text-[8px] font-black font-mono">TREINAR</span>
          </button>

          <button
            onClick={() => {
              navigate("/")
              setActiveTab("fichas")
            }}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "fichas" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Clipboard />
            <span className="text-[8px] font-black font-mono">FICHAS</span>
          </button>

          <button
            onClick={() => {
              navigate("/")
              setActiveTab("evolucao")
            }}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "evolucao" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Calendar />
            <span className="text-[8px] font-black font-mono">EVOLUÇÃO</span>
          </button>

          <button
            onClick={() => {
              navigate("/")
              setActiveTab("feed")
            }}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "feed" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Rss />
            <span className="text-[8px] font-black font-mono">FEED</span>
          </button>

          <button
            onClick={() => navigate(`/profile/${user.username}`)}
            className={`flex flex-col items-center gap-1 ${
              profileUsername ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.User />
            <span className="text-[8px] font-black font-mono">PERFIL</span>
          </button>
        </nav>
      </div>
    </>
  )
}
