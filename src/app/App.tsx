import { useState, useEffect } from "react"
import { Auth } from "./components/Auth"
import { supabase, getCurrentUser, signOut } from "./supabaseClient"
import { Icons } from "./components/Icons"
import { User, Cycle, Session, Post } from "./types"
import { toast, Toaster } from "sonner"
import { WorkoutPlans } from "./components/WorkoutPlans"
import { WorkoutTracker } from "./components/WorkoutTracker"
import { WorkoutHistory } from "./components/WorkoutHistory"

export default function App() {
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
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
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
        .select("*")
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
          .sort((a: { position: number }, b: { position: number }) => a.position - b.position)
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

      const { data: feedPosts, error: postsError } = await supabase
        .from("posts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20)
      if (postsError) throw postsError

      const postIds = feedPosts?.map((post) => post.id) || []
      if (postIds.length === 0) {
        setPosts([])
        return
      }

      const [
        { data: likes, error: likesError },
        { data: comments, error: commentsError },
      ] = await Promise.all([
        supabase
          .from("post_likes")
          .select("post_id,user_id")
          .in("post_id", postIds),
        supabase
          .from("post_comments")
          .select("*")
          .in("post_id", postIds)
          .order("created_at", { ascending: true }),
      ])
      if (likesError) throw likesError
      if (commentsError) throw commentsError

      setPosts(
        feedPosts.map((post) => ({
          ...post,
          likes: likes?.filter((like) => like.post_id === post.id).length || 0,
          has_liked:
            likes?.some(
              (like) => like.post_id === post.id && like.user_id === userId,
            ) || false,
          comments:
            comments
              ?.filter((comment) => comment.post_id === post.id)
              .map((comment) => ({
                id: comment.id,
                author: comment.user_id,
                author_name: comment.user_name,
                text: comment.text,
                created_at: comment.created_at,
              })) || [],
        })) as Post[],
      )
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

  const handleWorkoutCompleted = async (session: Session, photoFile: File | null) => {
    if (!user) return
    try {
      let photoUrl = ""
      if (photoFile) {
        if (photoFile.size > 5 * 1024 * 1024) {
          toast.error("O treino foi salvo, mas a foto excede 5 MB")
        } else {
          const extension = photoFile.name.split(".").pop()?.toLowerCase() || "jpg"
          const path = `${user.id}/${crypto.randomUUID()}.${extension}`
          const { error: uploadError } = await supabase.storage
            .from("forge-photos")
            .upload(path, photoFile, { contentType: photoFile.type })
          if (uploadError) throw uploadError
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

  const toggleLike = async (post: Post) => {
    if (!user) return
    try {
      if (post.has_liked) {
        const { error } = await supabase
          .from("post_likes")
          .delete()
          .eq("post_id", post.id)
          .eq("user_id", user.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from("post_likes")
          .insert({ post_id: post.id, user_id: user.id })
        if (error) throw error
      }
      setPosts((current) =>
        current.map((item) =>
          item.id === post.id
            ? {
                ...item,
                has_liked: !item.has_liked,
                likes: item.likes + (item.has_liked ? -1 : 1),
              }
            : item,
        ),
      )
    } catch (error) {
      console.error("Error toggling like:", error)
      toast.error("Não foi possível atualizar a curtida")
    }
  }

  const addComment = async (postId: string) => {
    if (!user) return
    const text = commentDrafts[postId]?.trim()
    if (!text) return
    try {
      const { data, error } = await supabase
        .from("post_comments")
        .insert({
          post_id: postId,
          user_id: user.id,
          user_name: user.name,
          text,
        })
        .select()
        .single()
      if (error) throw error
      setPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? {
                ...post,
                comments: [
                  ...(post.comments || []),
                  {
                    id: data.id,
                    author: data.user_id,
                    author_name: data.user_name,
                    text: data.text,
                    created_at: data.created_at,
                  },
                ],
              }
            : post,
        ),
      )
      setCommentDrafts((current) => ({ ...current, [postId]: "" }))
    } catch (error) {
      console.error("Error adding comment:", error)
      toast.error("Não foi possível publicar o comentário")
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
        {activeTab === "hoje" && !currentDay && (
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

        {activeTab === "hoje" && currentDay && (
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
                      onClick={() => setCurrentWeek((w) => Math.max(1, w - 1))}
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

        {activeTab === "historico" && <WorkoutHistory sessions={workoutHistory} />}

        {activeTab === "fichas" && (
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
        {activeTab === "feed" && (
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
            </div>

            {posts.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-8 text-center">
                <p className="text-zinc-600 text-sm">
                  Nenhum post ainda. Complete um treino para publicar!
                </p>
              </div>
            ) : (
              posts.map((post) => (
                <div
                  key={post.id}
                  className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-xs font-bold text-[#22a05e]">
                        {post.user_name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-white">
                          {post.user_name}
                        </h4>
                        <span className="text-[9px] font-mono text-zinc-500">
                          {post.user_tag} • {post.date}
                        </span>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono text-[#22a05e] font-bold bg-[#22a05e]/5 border border-[#22a05e]/10 px-2 py-0.5 rounded">
                      {post.workout_name}
                    </span>
                  </div>

                  {post.photo && (
                    <div className="w-full bg-zinc-900 rounded-xl overflow-hidden border border-zinc-900 mb-3">
                      <img
                        src={post.photo}
                        alt="Treino"
                        className="w-full h-auto object-cover max-h-72"
                      />
                    </div>
                  )}

                  <p className="text-xs text-zinc-300 mb-3">{post.caption}</p>

                  <div className="flex items-center gap-4 pt-2 border-t border-zinc-900/60">
                    <button
                      type="button"
                      onClick={() => toggleLike(post)}
                      className="flex items-center gap-1.5"
                      aria-label={post.has_liked ? "Remover curtida" : "Curtir"}
                    >
                      <Icons.Heart filled={post.has_liked} />
                      <span className="font-mono text-[11px] font-bold text-zinc-400">
                        {post.likes}
                      </span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <Icons.MessageCircle />
                      <span className="font-mono text-[11px] font-bold text-zinc-400">
                        {post.comments?.length || 0}
                      </span>
                    </div>
                  </div>
                  {post.comments?.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {post.comments.map((comment) => (
                        <p
                          key={comment.id}
                          className="text-[11px] text-zinc-400"
                        >
                          <span className="font-bold text-zinc-200">
                            {comment.author_name}
                          </span>{" "}
                          {comment.text}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex gap-2">
                    <input
                      value={commentDrafts[post.id] || ""}
                      onChange={(event) =>
                        setCommentDrafts((current) => ({
                          ...current,
                          [post.id]: event.target.value,
                        }))
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") addComment(post.id)
                      }}
                      maxLength={500}
                      placeholder="Escreva um comentário"
                      className="min-w-0 flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#22a05e]"
                    />
                    <button
                      type="button"
                      onClick={() => addComment(post.id)}
                      className="bg-[#22a05e] text-black px-3 rounded-lg text-[10px] font-black uppercase"
                    >
                      Enviar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: PERFIL */}
        {activeTab === "perfil" && (
          <div className="flex flex-col gap-4">
            <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-6 text-center">
              <div className="h-20 w-20 rounded-full bg-zinc-900 mx-auto mb-4 flex items-center justify-center text-2xl font-black text-[#22a05e] border-2 border-[#22a05e]">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <h3 className="text-lg font-black text-white">{user.name}</h3>
              <p className="text-sm text-zinc-500 font-mono">
                @{user.username}
              </p>
              <p className="text-xs text-zinc-400 mt-2 italic">{user.bio}</p>
            </div>

            <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4">
              <h4 className="text-xs font-bold text-white mb-3">
                Estatísticas
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-zinc-900 p-3 rounded-xl text-center">
                  <p className="text-2xl font-black text-[#22a05e]">
                    {progress.done}
                  </p>
                  <p className="text-[10px] text-zinc-500 font-mono">Treinos</p>
                </div>
                <div className="bg-zinc-900 p-3 rounded-xl text-center">
                  <p className="text-2xl font-black text-[#22a05e]">
                    {posts.length}
                  </p>
                  <p className="text-[10px] text-zinc-500 font-mono">Posts</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-zinc-950/95 border-t border-zinc-900 py-3.5 px-4 flex justify-between items-center z-40 backdrop-blur-md">
          <button
            onClick={() => setActiveTab("hoje")}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "hoje" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Dumbbell />
            <span className="text-[8px] font-black font-mono">TREINAR</span>
          </button>

          <button
            onClick={() => setActiveTab("fichas")}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "fichas" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Clipboard />
            <span className="text-[8px] font-black font-mono">FICHAS</span>
          </button>

          <button
            onClick={() => setActiveTab("historico")}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "historico" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Calendar />
            <span className="text-[8px] font-black font-mono">HISTÓRICO</span>
          </button>

          <button
            onClick={() => setActiveTab("feed")}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "feed" ? "text-[#22a05e]" : "text-zinc-500"
            }`}
          >
            <Icons.Rss />
            <span className="text-[8px] font-black font-mono">FEED</span>
          </button>

          <button
            onClick={() => setActiveTab("perfil")}
            className={`flex flex-col items-center gap-1 ${
              activeTab === "perfil" ? "text-[#22a05e]" : "text-zinc-500"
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
