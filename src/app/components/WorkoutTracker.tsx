import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { supabase } from "../supabaseClient"
import type { Cycle, Session, SessionExercise, SetData, User, WorkoutDay } from "../types"
import { Icons } from "./Icons"

interface WorkoutTrackerProps {
  user: User
  cycle: Cycle
  day: WorkoutDay
  week: number
  activeSession?: Session
  onSessionChanged: () => Promise<void>
  onCompleted: (session: Session, photo: File | null) => Promise<void>
}

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${minutes}:${remainder.toString().padStart(2, "0")}`
}

const metricsFor = (session: Session) => {
  const sets = session.session_exercises.flatMap((exercise) => exercise.session_sets)
  const completed = sets.filter((set) => set.completed)
  return {
    exercises: session.session_exercises.filter((exercise) =>
      exercise.session_sets.some((set) => set.completed),
    ).length,
    sets: completed.length,
    reps: completed.reduce((sum, set) => sum + (Number(set.reps) || 0), 0),
    volume: completed.reduce(
      (sum, set) => sum + (Number(set.weight) || 0) * (Number(set.reps) || 0),
      0,
    ),
  }
}

export function WorkoutTracker({
  user,
  cycle,
  day,
  week,
  activeSession,
  onSessionChanged,
  onCompleted,
}: WorkoutTrackerProps) {
  const [session, setSession] = useState<Session | null>(activeSession || null)
  const [starting, setStarting] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [showSummary, setShowSummary] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [restRemaining, setRestRemaining] = useState(0)
  const [photo, setPhoto] = useState<File | null>(null)
  const changing = useRef(false)
  const seriesPending = useRef(false)
  const [updatingSeries, setUpdatingSeries] = useState(false)
  const changeSeries = async (action: () => Promise<void>) => {
    if (changing.current || seriesPending.current) return
    seriesPending.current = true
    setUpdatingSeries(true)
    try {
      await action()
    } finally {
      seriesPending.current = false
      setUpdatingSeries(false)
    }
  }

  useEffect(() => {
    setSession(activeSession || null)
  }, [activeSession?.id, cycle.id, day.id, week])

  useEffect(() => {
    if (!session || session.status !== "in_progress") return
    const tick = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - new Date(session.started_at).getTime()) / 1000)))
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [session?.id, session?.started_at, session?.status])

  useEffect(() => {
    if (restRemaining <= 0) return
    const timer = window.setInterval(
      () => setRestRemaining((current) => Math.max(0, current - 1)),
      1000,
    )
    return () => window.clearInterval(timer)
  }, [restRemaining > 0])

  const metrics = useMemo(() => (session ? metricsFor(session) : null), [session])

  const startWorkout = async () => {
    if (changing.current) return
    changing.current = true
    setStarting(true)
    let sessionId: string | null = null
    try {
      const { data: created, error: sessionError } = await supabase
        .from("sessions")
        .insert({
          user_id: user.id,
          cycle_id: cycle.id,
          day_id: day.id,
          week,
          completed: false,
          status: "in_progress",
          cycle_name_snapshot: cycle.name,
          day_name_snapshot: day.name,
          started_at: new Date().toISOString(),
          notes: "",
        })
        .select("*")
        .single()
      if (sessionError) throw sessionError
      sessionId = created.id

      const exerciseRows = day.exercises.map((exercise, position) => ({
        session_id: created.id,
        original_exercise_id: exercise.id,
        exercise_name: exercise.name,
        planned_sets: exercise.sets,
        reps_target: exercise.repsTarget,
        rest_seconds: exercise.restSeconds || null,
        notes: exercise.notes || null,
        position,
      }))
      const { data: exercises, error: exercisesError } = await supabase
        .from("session_exercises")
        .insert(exerciseRows)
        .select("*")
      if (exercisesError) throw exercisesError

      const setRows = (exercises || []).flatMap((exercise: SessionExercise) =>
        Array.from({ length: exercise.planned_sets }, (_, index) => ({
          session_exercise_id: exercise.id,
          set_number: index + 1,
          is_extra: false,
          weight: null,
          reps: null,
          completed: false,
        })),
      )
      const { data: sets, error: setsError } = await supabase
        .from("session_sets")
        .insert(setRows)
        .select("*")
      if (setsError) throw setsError

      const fullSession = {
        ...created,
        session_exercises: (exercises || []).map((exercise: SessionExercise) => ({
          ...exercise,
          session_sets: (sets || [])
            .filter((set: SetData) => set.session_exercise_id === exercise.id)
            .sort((a: SetData, b: SetData) => (a.set_number || 0) - (b.set_number || 0)),
        })),
      } as Session
      setSession(fullSession)
      toast.success("Treino iniciado")
      await onSessionChanged()
    } catch (error) {
      if (sessionId) await supabase.from("sessions").delete().eq("id", sessionId)
      console.error("Error starting workout:", error)
      toast.error("Não foi possível iniciar o treino. Tente novamente.")
    } finally {
      changing.current = false
      setStarting(false)
    }
  }

  const updateSetLocally = (
    exerciseId: string,
    setId: string,
    field: "weight" | "reps",
    value: string,
  ) => {
    setSession((current) =>
      current
        ? {
            ...current,
            session_exercises: current.session_exercises.map((exercise) =>
              exercise.id === exerciseId
                ? {
                    ...exercise,
                    session_sets: exercise.session_sets.map((set) =>
                      set.id === setId ? { ...set, [field]: value } : set,
                    ),
                  }
                : exercise,
            ),
          }
        : current,
    )
  }

  const saveSetValues = async (set: SetData) => {
    const weight = set.weight == null || set.weight === "" ? null : Number(set.weight)
    const reps = set.reps == null || set.reps === "" ? null : Number(set.reps)
    const { error } = await supabase
      .from("session_sets")
      .update({ weight, reps })
      .eq("id", set.id)
    if (error) toast.error("Não foi possível salvar a série")
  }

  const toggleSet = async (exercise: SessionExercise, set: SetData) => {
    if (!set.completed && (!set.reps || Number(set.reps) <= 0)) {
      toast.error("Informe as repetições realizadas")
      return
    }
    const completed = !set.completed
    const completedAt = completed ? new Date().toISOString() : null
    const { error } = await supabase
      .from("session_sets")
      .update({
        weight: set.weight == null || set.weight === "" ? null : Number(set.weight),
        reps: set.reps == null || set.reps === "" ? null : Number(set.reps),
        completed,
        completed_at: completedAt,
      })
      .eq("id", set.id)
      .select("id")
      .single()
    if (error) {
      toast.error("Não foi possível atualizar a série")
      return
    }
    setSession((current) =>
      current
        ? {
            ...current,
            session_exercises: current.session_exercises.map((item) =>
              item.id === exercise.id
                ? {
                    ...item,
                    session_sets: item.session_sets.map((itemSet) =>
                      itemSet.id === set.id
                        ? { ...itemSet, completed, completed_at: completedAt }
                        : itemSet,
                    ),
                  }
                : item,
            ),
          }
        : current,
    )
    if (completed && exercise.rest_seconds) setRestRemaining(exercise.rest_seconds)
  }

  const addExtraSet = async (exercise: SessionExercise) => {
    const nextNumber =
      Math.max(0, ...exercise.session_sets.map((set) => set.set_number || 0)) + 1
    const { data, error } = await supabase
      .from("session_sets")
      .insert({
        session_exercise_id: exercise.id,
        set_number: nextNumber,
        is_extra: true,
        completed: false,
      })
      .select("*")
      .single()
    if (error) {
      toast.error("Não foi possível adicionar a série")
      return
    }
    setSession((current) =>
      current
        ? {
            ...current,
            session_exercises: current.session_exercises.map((item) =>
              item.id === exercise.id
                ? { ...item, session_sets: [...item.session_sets, data as SetData] }
                : item,
            ),
          }
        : current,
    )
  }

  const removeSet = async (exerciseId: string, set: SetData) => {
    if (set.completed) return
    const { error } = await supabase.from("session_sets").delete().eq("id", set.id).select("id").single()
    if (error) {
      toast.error("Não foi possível remover a série")
      return
    }
    setSession((current) =>
      current
        ? {
            ...current,
            session_exercises: current.session_exercises.map((exercise) =>
              exercise.id === exerciseId
                ? {
                    ...exercise,
                    session_sets: exercise.session_sets.filter((item) => item.id !== set.id),
                  }
                : exercise,
            ),
          }
        : current,
    )
  }

  const finishWorkout = async () => {
    if (changing.current || seriesPending.current) return
    if (!session || session.status !== "in_progress" || cancelling || !metrics || metrics.sets === 0) {
      toast.error("Conclua pelo menos uma série antes de finalizar")
      return
    }
    changing.current = true
    setFinishing(true)
    const completedAt = new Date().toISOString()
    const duration = Math.max(
      0,
      Math.floor((new Date(completedAt).getTime() - new Date(session.started_at).getTime()) / 1000),
    )
    const { data, error } = await supabase
      .from("sessions")
      .update({
        status: "completed",
        completed: true,
        completed_at: completedAt,
        duration_seconds: duration,
        date: new Date().toISOString(),
        notes: session.notes || "",
      })
      .eq("id", session.id)
      .eq("user_id", user.id)
      .eq("status", "in_progress")
      .select("*")
      .maybeSingle()
    if (error || !data) {
      toast.error("Não foi possível finalizar o treino")
      changing.current = false
      setFinishing(false)
      return
    }
    const completedSession = { ...session, ...data } as Session
    setSession(completedSession)
    setShowSummary(false)
    try {
      await onCompleted(completedSession, photo)
      await onSessionChanged()
      setSession(null)
      setPhoto(null)
      setRestRemaining(0)
    } finally {
      changing.current = false
      setFinishing(false)
    }
  }

  const cancelWorkout = async () => {
    if (
      !session ||
      session.status !== "in_progress" ||
      changing.current || seriesPending.current ||
      !window.confirm("Cancelar este treino? Todos os exercícios e séries preenchidos nesta sessão serão descartados.")
    ) return

    changing.current = true
    setCancelling(true)
    setShowSummary(false)
    const { data, error } = await supabase
      .from("sessions")
      .delete()
      .eq("id", session.id)
      .eq("user_id", user.id)
      .eq("status", "in_progress")
      .select("id")
      .maybeSingle()
    if (error || !data) {
      toast.error("Não foi possível cancelar o treino")
      changing.current = false
      setCancelling(false)
      return
    }
    setSession(null)
    setPhoto(null)
    setRestRemaining(0)
    toast.success("Treino cancelado")
    await onSessionChanged()
    changing.current = false
    setCancelling(false)
  }

  if (finishing && session?.status !== "in_progress") {
    return <p role="status" className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4 text-sm text-zinc-300">Treino salvo. Atualizando histórico e publicação…</p>
  }

  if (!session) {
    return (
      <div className="space-y-3">
        <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4">
          <p className="text-[9px] font-mono text-[#22a05e] uppercase">Pronto para treinar</p>
          <h2 className="text-lg font-black text-white mt-1">{day.name}</h2>
          <p className="text-xs text-zinc-500 mt-1">
            {cycle.name} • Semana {week} • {day.exercises.length} exercícios
          </p>
        </div>
        {day.exercises.map((exercise, index) => (
          <div key={exercise.id} className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4">
            <div className="flex gap-3">
              <span className="h-7 w-7 shrink-0 rounded-lg bg-zinc-900 text-[#22a05e] flex items-center justify-center text-xs font-black">
                {index + 1}
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">{exercise.name}</h3>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {exercise.sets} séries • {exercise.repsTarget} reps
                  {exercise.restSeconds ? ` • ${exercise.restSeconds}s descanso` : ""}
                </p>
                {exercise.notes && <p className="text-[10px] text-zinc-400 mt-2">{exercise.notes}</p>}
              </div>
            </div>
          </div>
        ))}
        <button
          type="button"
          disabled={starting || cancelling || finishing}
          onClick={startWorkout}
          className="w-full py-3.5 rounded-xl bg-[#22a05e] text-black text-xs font-black uppercase disabled:opacity-50"
        >
          {starting ? "Iniciando..." : "Iniciar treino"}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {updatingSeries && <p role="status" className="text-sm text-zinc-400">Atualizando série…</p>}
      <div className="sticky top-2 z-30 bg-zinc-950/95 backdrop-blur border border-zinc-800 rounded-2xl p-3 flex items-center justify-between">
        <div>
          <p className="text-[9px] uppercase font-mono text-[#22a05e]">Treino em andamento</p>
          <h2 className="text-sm font-black text-white">{session.day_name_snapshot}</h2>
        </div>
        <div className="text-right">
          <p className="text-lg font-black font-mono text-white">{formatDuration(elapsed)}</p>
          {restRemaining > 0 && (
            <button onClick={() => setRestRemaining(0)} className="text-[9px] text-[#22a05e] font-mono">
              Descanso {formatDuration(restRemaining)} · pular
            </button>
          )}
        </div>
      </div>

      {session.session_exercises.map((exercise, exerciseIndex) => (
        <section key={exercise.id} className="bg-zinc-950 border border-zinc-900 rounded-2xl overflow-hidden">
          <header className="p-3 border-b border-zinc-900 bg-zinc-900/20">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-white">
                  {exerciseIndex + 1}. {exercise.exercise_name}
                </p>
                <p className="text-[9px] text-zinc-500 mt-1">
                  Meta {exercise.planned_sets} × {exercise.reps_target}
                  {exercise.rest_seconds ? ` • descanso ${exercise.rest_seconds}s` : ""}
                </p>
              </div>
              <span className="text-[9px] font-mono text-[#22a05e]">
                {exercise.session_sets.filter((set) => set.completed).length}/{exercise.session_sets.length}
              </span>
            </div>
            {exercise.notes && <p className="text-[10px] text-zinc-400 mt-2">{exercise.notes}</p>}
          </header>
          <div className="p-3 space-y-2">
            <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-1.5 px-1.5 text-center font-mono text-sm text-zinc-400">
              <span>#</span><span>Carga kg</span><span>Reps</span><span>Feita</span>
            </div>
            {exercise.session_sets.map((set) => (
              <div
                key={set.id}
                className={`grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5 rounded-xl p-1.5 ${
                  set.completed ? "bg-[#22a05e]/10 border border-[#22a05e]/20" : "bg-zinc-900/50"
                }`}
              >
                <div className="text-center">
                  <span className="text-sm font-bold text-zinc-300">{set.set_number}</span>
                  {set.is_extra && <span title="Série extra" aria-label="Série extra" className="block text-xs text-[#58c98b]">+</span>}
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  inputMode="decimal"
                  aria-label={`Carga em kg, série ${set.set_number} de ${exercise.exercise_name}`}
                  value={set.weight ?? ""}
                  onChange={(event) => updateSetLocally(exercise.id, set.id!, "weight", event.target.value)}
                  onBlur={() => saveSetValues(set)}
                  className="min-h-11 w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 text-center font-mono text-base text-white focus-visible:outline-[#58c98b]"
                />
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  aria-label={`Repetições, série ${set.set_number} de ${exercise.exercise_name}`}
                  value={set.reps ?? ""}
                  onChange={(event) => updateSetLocally(exercise.id, set.id!, "reps", event.target.value)}
                  onBlur={() => saveSetValues(set)}
                  className="min-h-11 w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 text-center font-mono text-base text-white focus-visible:outline-[#58c98b]"
                />
                <button
                  type="button"
                  disabled={updatingSeries || cancelling || finishing}
                  onClick={() => changeSeries(() => toggleSet(exercise, set))}
                  aria-pressed={set.completed}
                  aria-label={set.completed ? "Reabrir série" : "Concluir série"}
                  className={`flex h-11 w-11 items-center justify-center rounded-lg focus-visible:outline-[#58c98b] ${
                    set.completed ? "bg-[#22a05e] text-black" : "bg-zinc-800 text-zinc-300"
                  }`}
                >
                  <Icons.Check />
                </button>
                {set.is_extra && !set.completed && (
                  <button
                    type="button"
                    disabled={updatingSeries || cancelling || finishing}
                    onClick={() => changeSeries(() => removeSet(exercise.id, set))}
                    className="col-start-4 flex h-11 w-11 items-center justify-center rounded-lg text-red-300 focus-visible:outline-[#58c98b]"
                    aria-label="Remover série extra"
                  >
                    <Icons.Trash />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              disabled={updatingSeries || cancelling || finishing}
              onClick={() => changeSeries(() => addExtraSet(exercise))}
              className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-zinc-700 text-sm font-bold text-zinc-300 focus-visible:outline-[#58c98b]"
            >
              <Icons.Plus /> Série extra
            </button>
          </div>
        </section>
      ))}

      <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3">
        <textarea
          rows={2}
          value={session.notes || ""}
          onChange={(event) => setSession({ ...session, notes: event.target.value })}
          onBlur={async () => {
            const { error } = await supabase.from("sessions").update({ notes: session.notes }).eq("id", session.id).eq("status", "in_progress")
            if (error) toast.error("Não foi possível salvar as observações")
          }}
          aria-label="Observações privadas do treino"
          placeholder="Observações privadas do treino"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-base text-white focus-visible:outline-[#58c98b]"
        />
        <label className="flex items-center justify-center gap-2 border border-zinc-800 rounded-xl p-2.5 text-xs text-zinc-400 cursor-pointer">
          <Icons.Camera /> {photo ? photo.name : "Foto opcional para o feed"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (!file) return
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
              toast.error("Use uma imagem JPG, PNG ou WebP de até 5 MB")
              return
            }
            setPhoto(file)
          }} />
        </label>
        {photo && <button type="button" onClick={() => setPhoto(null)} className="min-h-11 text-sm text-zinc-300">Remover foto selecionada</button>}
      </div>

      <button
        type="button"
        disabled={updatingSeries || cancelling || finishing}
        onClick={() => {
          if (!metrics?.sets) toast.error("Conclua pelo menos uma série")
          else setShowSummary(true)
        }}
        className="w-full py-3.5 rounded-xl bg-[#22a05e] text-black text-xs font-black uppercase"
      >
        Revisar e finalizar
      </button>
      <button
        type="button"
        onClick={cancelWorkout}
        disabled={updatingSeries || cancelling || finishing}
        className="w-full rounded-xl border border-red-500/30 py-3 text-xs font-bold uppercase text-red-400 disabled:opacity-50"
      >
        {cancelling ? "Cancelando..." : "Cancelar treino"}
      </button>

      {showSummary && metrics && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center">
          <div className="max-h-[calc(100dvh-2rem-env(safe-area-inset-bottom))] w-full max-w-md overflow-y-auto rounded-3xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
            <p className="text-[9px] text-[#22a05e] uppercase font-mono">Resumo do treino</p>
            <h2 className="text-xl font-black text-white mt-1">{session.day_name_snapshot}</h2>
            <p className="text-xs text-zinc-500">{session.cycle_name_snapshot}</p>
            <div className="grid grid-cols-2 gap-2 my-5">
              {[
                ["Exercícios", metrics.exercises],
                ["Séries", metrics.sets],
                ["Repetições", metrics.reps],
                ["Volume", `${metrics.volume.toLocaleString("pt-BR")} kg`],
                ["Duração", formatDuration(elapsed)],
              ].map(([label, value]) => (
                <div key={label} className="bg-zinc-900 rounded-xl p-3">
                  <p className="text-[9px] text-zinc-500 uppercase">{label}</p>
                  <p className="text-base font-black text-white mt-1">{value}</p>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-zinc-500 mb-4">
              Confirme para salvar no histórico e publicar no feed. As observações não serão publicadas.
            </p>
            <div className="flex gap-2">
              <button disabled={finishing} onClick={() => setShowSummary(false)} className="flex-1 py-3 rounded-xl bg-zinc-900 text-zinc-300 text-xs font-bold">
                Continuar
              </button>
              <button disabled={finishing} onClick={finishWorkout} className="flex-1 py-3 rounded-xl bg-[#22a05e] text-black text-xs font-black disabled:opacity-50">
                {finishing ? "Salvando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
