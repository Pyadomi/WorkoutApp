import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { supabase } from "../supabaseClient"
import type { Cycle, Session, SessionExercise, SetData, User, WorkoutDay } from "../types"
import { Icons } from "./Icons"
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Pencil, Play, SkipForward, Timer } from "lucide-react"
import { previousExerciseSets } from "../workoutAnalytics"
import { Anatomy, iconButton, panel, whiteButton } from "./ForgeShell"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog"

interface WorkoutTrackerProps {
  user: User
  cycle: Cycle
  day: WorkoutDay
  week: number
  activeSession?: Session
  history: Session[]
  onEditPlan: () => void
  onExpandedChange: (expanded: boolean) => void
  onRestChange: (deadline: number) => void
  onSessionChanged: () => Promise<void>
  onCompleted: (session: Session, photo: File | null) => Promise<void>
}

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${String(minutes).padStart(2, "0")}:${remainder.toString().padStart(2, "0")}`
}

export function RestBar({ deadline, onChange, expanded }: { deadline: number; onChange: (deadline: number) => void; expanded: boolean }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    setNow(Date.now())
    if (!deadline) return
    const tick = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= deadline) onChange(0)
    }, 250)
    return () => window.clearInterval(tick)
  }, [deadline, onChange])
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000))
  if (!remaining) return null
  return <aside aria-label="Cronômetro de descanso" className={`fixed left-1/2 z-[46] flex w-[calc(100%-2rem)] max-w-[26rem] -translate-x-1/2 items-center justify-between gap-2 rounded-full border border-forge-border bg-forge-pill px-2 py-1.5 shadow-xl ${expanded ? "bottom-[max(1rem,env(safe-area-inset-bottom))]" : "bottom-[calc(5.6rem+env(safe-area-inset-bottom))]"}`}>
    <button aria-label="Reduzir descanso em 15 segundos" onClick={() => onChange(deadline - 15000)} className="size-11 rounded-full bg-white/10 text-sm font-extrabold">−15</button>
    <div className="flex min-w-0 items-center gap-2">
      <span role="timer" className="text-base font-black tabular-nums">{formatDuration(remaining)}</span>
      <button onClick={() => onChange(0)} className="flex min-h-11 items-center gap-1 px-1 text-sm font-extrabold">Pular <SkipForward size={14} /></button>
    </div>
    <button aria-label="Adicionar 15 segundos ao descanso" onClick={() => onChange(deadline + 15000)} className="size-11 rounded-full bg-white/10 text-sm font-extrabold">+15</button>
  </aside>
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
  history,
  onEditPlan,
  onExpandedChange,
  onRestChange,
  onSessionChanged,
  onCompleted,
}: WorkoutTrackerProps) {
  const [session, setSession] = useState<Session | null>(activeSession || null)
  const [starting, setStarting] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [showSummary, setShowSummary] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [exerciseIndex, setExerciseIndex] = useState(0)
  const resumeButton = useRef<HTMLButtonElement>(null)
  const minimizeButton = useRef<HTMLButtonElement>(null)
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
    if (expanded && session?.status === "in_progress") minimizeButton.current?.focus()
  }, [expanded, session?.id])

  useEffect(() => {
    onExpandedChange(expanded)
    return () => onExpandedChange(false)
  }, [expanded, onExpandedChange])

  const metrics = useMemo(() => (session ? metricsFor(session) : null), [session])

  const startWorkout = async (index = 0) => {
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
      setExerciseIndex(index)
      setExpanded(true)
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
    if (completed && exercise.rest_seconds) onRestChange(Date.now() + exercise.rest_seconds * 1000)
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
    setExpanded(false)
    try {
      await onCompleted(completedSession, photo)
      await onSessionChanged()
      setSession(null)
      setPhoto(null)
      onRestChange(0)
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
    setExpanded(false)
    onRestChange(0)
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
      <section className={`${panel} relative space-y-4 bg-linear-to-b from-[#261418] via-[#171417] p-4`}>
        <header className="flex min-h-24 items-start justify-between gap-2">
          <div className="min-w-0 pt-2">
            <p className="text-sm font-medium text-zinc-400">{day.exercises.length} exercícios • Semana {week}</p>
            <h2 className="mt-1 break-words text-2xl font-black tracking-tight">{day.name}</h2>
            <p className="mt-1 break-words text-sm font-bold text-zinc-300">{cycle.name}</p>
          </div>
          <Anatomy name={day.name} />
          <button onClick={onEditPlan} aria-label="Editar ficha ativa" className={`${iconButton} absolute top-2 right-2 bg-forge-pill`}><Pencil size={16} /></button>
        </header>
        <button type="button" disabled={starting || !day.exercises.length} onClick={() => startWorkout()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-forge-accent bg-black/70 text-sm font-extrabold disabled:opacity-50">
          <Play size={16} fill="currentColor" /> {starting ? "Iniciando…" : "Iniciar treino"}
        </button>
        <div className="space-y-2">
          {day.exercises.map((exercise, index) => (
            <button key={exercise.id} disabled={starting} onClick={() => startWorkout(index)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-white/5 disabled:opacity-60">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white" aria-hidden="true">
                <svg width="34" height="34" viewBox="0 0 36 36"><rect x="6" y="16" width="24" height="4" rx="2" fill="#18181c" /><rect x="3" y="11" width="4" height="14" rx="1.5" fill="#e11d48" /><rect x="29" y="11" width="4" height="14" rx="1.5" fill="#e11d48" /></svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-extrabold">{exercise.name}</span>
                <span className="mt-0.5 block text-sm text-forge-muted">{exercise.sets} séries • {exercise.repsTarget} reps{exercise.restSeconds ? ` • ${exercise.restSeconds}s` : ""}</span>
                {exercise.notes && <span className="mt-1 block text-sm text-forge-muted">{exercise.notes}</span>}
              </span>
              <ChevronRight size={16} className="shrink-0 text-forge-muted" />
            </button>
          ))}
        </div>
      </section>
    )
  }

  const ordered = [...session.session_exercises].sort((a, b) => a.position - b.position)
  const exercise = ordered[exerciseIndex]
  const previous = exercise ? previousExerciseSets(history, session, exercise) : []
  const nextSet = exercise?.session_sets.find((set) => !set.completed)?.id
  const review = () => {
    if (!metrics?.sets) toast.error("Conclua pelo menos uma série")
    else setShowSummary(true)
  }
  const finishButton = "min-h-11 rounded-full bg-forge-positive px-4 text-sm font-black text-black disabled:opacity-50"
  const busy = updatingSeries || cancelling || finishing
  const grid = "grid grid-cols-[2.15rem_minmax(0,1.2fr)_minmax(0,1.15fr)_minmax(0,0.8fr)_2.75rem] items-center gap-1.5 px-2"
  if (!expanded) return <section className={`${panel} flex flex-wrap items-center justify-between gap-3 p-4`}>
    <div><p className="text-sm font-bold text-forge-muted">Treino em andamento</p><h2 className="font-black">{session.day_name_snapshot} · {formatDuration(elapsed)}</h2></div>
    <button ref={resumeButton} onClick={() => setExpanded(true)} className={whiteButton}>Retomar</button>
  </section>

  return (
    <div className="fixed inset-0 z-40 bg-forge-outer">
      <section aria-label="Execução do treino" className="mx-auto flex h-dvh max-w-[28rem] flex-col bg-forge-bg pt-[env(safe-area-inset-top)] sm:border-x sm:border-forge-border">
      <header className="grid shrink-0 grid-cols-[1fr_minmax(0,2fr)_1fr] items-center gap-2 border-b border-forge-border px-3 py-2">
        <button ref={minimizeButton} onClick={() => { setExpanded(false); requestAnimationFrame(() => resumeButton.current?.focus()) }} aria-label="Minimizar treino" className={`${iconButton} border border-forge-border bg-forge-card`}><ChevronDown size={20} /></button>
        <div className="text-center">
          <p className="break-words text-xs font-extrabold uppercase text-rose-400">Treino em andamento · {session.day_name_snapshot}</p>
          <p role="timer" className="text-base font-black tabular-nums">{formatDuration(elapsed)}</p>
        </div>
        <button onClick={review} disabled={busy} className={finishButton}>Finalizar</button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pt-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      {exercise && <>
        <div className={`${panel} space-y-2 bg-forge-pill p-3`}>
          <div className="flex flex-wrap justify-between gap-1 text-sm"><label htmlFor="session-exercise" className="text-sm font-bold">Ordem do treino</label><span className="font-bold text-rose-400">Exercício {exerciseIndex + 1} de {ordered.length}</span></div>
          <div className="flex items-center gap-2">
            <button aria-label="Exercício anterior" disabled={exerciseIndex === 0} onClick={() => setExerciseIndex(exerciseIndex - 1)} className={`${iconButton} bg-white/10 disabled:opacity-30`}><ChevronLeft size={18} /></button>
            <select id="session-exercise" value={exerciseIndex} onChange={(event) => setExerciseIndex(Number(event.target.value))} className="min-h-11 min-w-0 flex-1 truncate rounded-2xl border border-forge-border bg-forge-surface px-3 text-sm font-bold">
              {ordered.map((item, index) => <option key={item.id} value={index}>{index + 1}. {item.exercise_name}</option>)}
            </select>
            <button aria-label="Próximo exercício" disabled={exerciseIndex >= ordered.length - 1} onClick={() => setExerciseIndex(exerciseIndex + 1)} className={`${iconButton} bg-white/10 disabled:opacity-30`}><ChevronRight size={18} /></button>
          </div>
        </div>
        <section key={exercise.id} className="space-y-3" aria-labelledby="focused-exercise">
          <header className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-extrabold tracking-wide text-rose-400">{exerciseIndex + 1}º EXERCÍCIO</p>
              <h2 id="focused-exercise" className="break-words text-xl font-black uppercase tracking-tight">{exercise.exercise_name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-forge-muted">
                {exercise.rest_seconds ? <button className="inline-flex min-h-11 items-center gap-1.5 font-bold hover:text-white" onClick={() => onRestChange(Date.now() + exercise.rest_seconds! * 1000)}><Timer size={16} /> Descanso {exercise.rest_seconds}s ›</button> : <span>Sem descanso definido</span>}
                <span>Meta {exercise.planned_sets} × {exercise.reps_target}</span>
              </div>
            </div>
            <span className="rounded-full border border-forge-border bg-forge-card px-2 py-1 text-sm font-extrabold tabular-nums">{exercise.session_sets.filter((set) => set.completed).length}/{exercise.session_sets.length}</span>
          </header>
          {exercise.notes && <p className="text-sm text-forge-muted">{exercise.notes}</p>}
          <div role="table" aria-label="Séries do exercício" aria-busy={updatingSeries} className="space-y-2">
            <div role="row" className={`${grid} text-center text-xs font-extrabold uppercase text-forge-muted`}>
              {["Série", "Anterior", "KG", "Reps", "Feito"].map((label) => <span key={label} role="columnheader">{label}</span>)}
            </div>
            {exercise.session_sets.map((set) => {
              const prior = previous.find((item) => item.set_number === set.set_number)
              return (
              <div
                key={set.id}
                role="row"
                className={`${grid} rounded-2xl border py-1.5 ${set.completed ? "border-forge-positive/40 bg-forge-card" : set.id === nextSet ? "border-forge-accent/70 bg-[#261418]" : "border-forge-border bg-forge-card"}`}
              >
                <div role="cell" className="text-center text-sm font-extrabold">
                  {set.set_number}{set.is_extra && <span title="Série extra">+</span>}
                </div>
                <div role="cell" className="text-center text-sm font-semibold tabular-nums text-forge-muted">{prior ? `${prior.weight == null || prior.weight === "" ? "—" : Number(prior.weight).toLocaleString("pt-BR")} × ${prior.reps}` : "—"}</div>
                <div role="cell"><input
                  type="number"
                  min="0"
                  step="0.5"
                  inputMode="decimal"
                  aria-label={`Carga em kg, série ${set.set_number} de ${exercise.exercise_name}`}
                  value={set.weight ?? ""}
                  onChange={(event) => updateSetLocally(exercise.id, set.id!, "weight", event.target.value)}
                  onBlur={() => saveSetValues(set)}
                  className="min-h-11 w-full min-w-0 rounded-xl border border-forge-border bg-forge-bg text-center text-base font-black"
                /></div>
                <div role="cell"><input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  aria-label={`Repetições, série ${set.set_number} de ${exercise.exercise_name}`}
                  value={set.reps ?? ""}
                  onChange={(event) => updateSetLocally(exercise.id, set.id!, "reps", event.target.value)}
                  onBlur={() => saveSetValues(set)}
                  className="min-h-11 w-full min-w-0 rounded-xl border border-forge-border bg-forge-bg text-center text-base font-black"
                /></div>
                <div role="cell"><button
                  type="button"
                  disabled={updatingSeries || cancelling || finishing}
                  onClick={() => changeSeries(() => toggleSet(exercise, set))}
                  aria-pressed={set.completed}
                  aria-label={`${set.completed ? "Reabrir" : "Concluir"} série ${set.set_number}`}
                  className="grid size-11 place-items-center rounded-full"
                >
                  <span className={`grid size-8 place-items-center rounded-full border ${set.completed ? "border-forge-positive bg-forge-positive text-black" : "border-white/25 bg-forge-pill"}`}>{set.completed && <Icons.Check />}</span>
                </button></div>
                {set.is_extra && !set.completed && (
                  <div role="cell" className="col-span-5 flex justify-end"><button
                    type="button"
                    disabled={updatingSeries || cancelling || finishing}
                    onClick={() => changeSeries(() => removeSet(exercise.id, set))}
                    className={`${iconButton} text-rose-400`}
                    aria-label="Remover série extra"
                  >
                    <Icons.Trash />
                  </button></div>
                )}
              </div>
            )})}
          </div>
            <button
              type="button"
              disabled={updatingSeries || cancelling || finishing}
              onClick={() => changeSeries(() => addExtraSet(exercise))}
              className={`${panel} flex min-h-11 w-full items-center justify-center gap-1 text-sm font-bold hover:bg-forge-pill`}
            >
              <Icons.Plus /> Série extra
            </button>
        </section>
        {exerciseIndex < ordered.length - 1 && <button className={`${whiteButton} w-full`} onClick={() => setExerciseIndex(exerciseIndex + 1)}>Próximo exercício ({exerciseIndex + 2}/{ordered.length}) <ArrowRight size={16} /></button>}
      </>}

      <div className={`${panel} space-y-3 p-4`}>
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
        <label className="flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-2 rounded-xl border border-forge-border p-2.5 text-sm text-forge-muted focus-within:ring-2 focus-within:ring-white">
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
      <button
        type="button"
        disabled={updatingSeries || cancelling || finishing}
        onClick={review}
        className={`${finishButton} w-full uppercase`}
      >
        Revisar e finalizar
      </button>
      <button
        type="button"
        onClick={cancelWorkout}
        disabled={updatingSeries || cancelling || finishing}
        className="w-full min-h-11 rounded-full border border-forge-accent/40 bg-forge-accent/10 text-sm font-bold uppercase text-rose-400 disabled:opacity-50"
      >
        {cancelling ? "Cancelando..." : "Cancelar treino"}
      </button>
      </div>
      </div>
      </section>

      {showSummary && metrics && (
        <Dialog open onOpenChange={(open) => { if (!open && !finishing) setShowSummary(false) }}>
          <DialogContent>
            <DialogTitle>Resumo · {session.day_name_snapshot}</DialogTitle>
            <DialogDescription>{session.cycle_name_snapshot}</DialogDescription>
            <div className="grid grid-cols-2 gap-2 my-5">
              {[
                ["Exercícios", metrics.exercises],
                ["Séries", metrics.sets],
                ["Repetições", metrics.reps],
                ["Volume", `${metrics.volume.toLocaleString("pt-BR")} kg`],
                ["Duração", formatDuration(elapsed)],
              ].map(([label, value]) => (
                <div key={label} className="bg-zinc-900 rounded-xl p-3">
                  <p className="text-sm text-forge-muted">{label}</p>
                  <p className="text-base font-black text-white mt-1">{value}</p>
                </div>
              ))}
            </div>
            <p className="text-sm text-forge-muted">
              Confirme para salvar no histórico e publicar no feed. As observações não serão publicadas.
            </p>
            <div className="flex gap-2">
              <button disabled={finishing} onClick={() => setShowSummary(false)} className={`${whiteButton} flex-1`}>
                Continuar
              </button>
              <button disabled={finishing} onClick={finishWorkout} className={`${finishButton} flex-1`}>
                {finishing ? "Salvando..." : "Confirmar"}
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
//for commit

