import { useState } from "react"
import type { Session } from "../types"
import { sessionVolume } from "../workoutAnalytics"
import { Icons } from "./Icons"

const durationLabel = (seconds?: number | null) => {
  if (!seconds) return "—"
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return hours ? `${hours}h ${minutes}min` : `${minutes} min`
}

interface WorkoutHistoryProps {
  sessions: Session[]
  onDelete: (session: Session) => Promise<boolean>
}

export function WorkoutHistory({ sessions, onDelete }: WorkoutHistoryProps) {
  const [selected, setSelected] = useState<Session | null>(null)
  const [deletingId, setDeletingId] = useState("")
  const completed = sessions.filter((session) => session.status === "completed")

  const deleteSession = async (session: Session) => {
    if (
      deletingId ||
      !window.confirm(
        "Excluir este treino do histórico? Exercícios e séries registrados também serão removidos. Publicações não serão afetadas.",
      )
    )
      return
    setDeletingId(session.id)
    try {
      if (await onDelete(session)) setSelected(null)
    } finally {
      setDeletingId("")
    }
  }

  if (selected) {
    const sets = selected.session_exercises.flatMap(
      (exercise) => exercise.session_sets,
    )
    return (
      <div className="space-y-4">
        <button
          onClick={() => setSelected(null)}
          className="text-xs text-[#22a05e] font-bold"
        >
          ← Voltar ao histórico
        </button>
        <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4">
          <p className="text-[9px] uppercase text-[#22a05e] font-mono">
            Treino concluído
          </p>
          <h2 className="text-lg font-black text-white mt-1">
            {selected.day_name_snapshot}
          </h2>
          <p className="text-xs text-zinc-500">
            {selected.cycle_name_snapshot} •{" "}
            {new Date(
              selected.completed_at || selected.created_at,
            ).toLocaleString("pt-BR")}
          </p>
          <div className="grid grid-cols-2 gap-2 mt-4 text-center">
            <div className="bg-zinc-900 rounded-xl p-2">
              <p className="text-lg font-black text-white">
                {sets.filter((set) => set.completed).length}
              </p>
              <p className="text-[8px] text-zinc-500 uppercase">Séries</p>
            </div>
            <div className="bg-zinc-900 rounded-xl p-2">
              <p className="text-lg font-black text-white">
                {sets.reduce(
                  (sum, set) =>
                    sum + (set.completed ? Number(set.reps) || 0 : 0),
                  0,
                )}
              </p>
              <p className="text-[8px] text-zinc-500 uppercase">Reps</p>
            </div>
            <div className="bg-zinc-900 rounded-xl p-2">
              <p className="text-sm font-black text-white">
                {durationLabel(selected.duration_seconds)}
              </p>
              <p className="text-[8px] text-zinc-500 uppercase">Duração</p>
            </div>
            <div className="bg-zinc-900 rounded-xl p-2">
              <p className="text-sm font-black text-white">
                {sessionVolume(selected).toLocaleString("pt-BR", {
                  maximumFractionDigits: 1,
                })}{" "}
                kg
              </p>
              <p className="text-[8px] text-zinc-500 uppercase">Volume</p>
            </div>
          </div>
        </div>
        {selected.session_exercises.map((exercise) => (
          <section
            key={exercise.id}
            className="bg-zinc-950 border border-zinc-900 rounded-2xl overflow-hidden"
          >
            <header className="p-3 border-b border-zinc-900">
              <h3 className="text-sm font-bold text-white">
                {exercise.exercise_name}
              </h3>
              <p className="text-[9px] text-zinc-500">
                Planejado: {exercise.planned_sets} × {exercise.reps_target}
              </p>
            </header>
            <div className="p-3 space-y-2">
              {exercise.session_sets
                .filter((set) => set.completed)
                .map((set) => (
                  <div
                    key={set.id}
                    className="flex justify-between bg-zinc-900 rounded-lg p-2.5 text-xs"
                  >
                    <span className="text-zinc-500">
                      Série {set.set_number}
                      {set.is_extra ? " · extra" : ""}
                    </span>
                    <span className="font-mono font-bold text-white">
                      {set.weight || 0} kg × {set.reps} reps
                    </span>
                  </div>
                ))}
            </div>
          </section>
        ))}
        {selected.notes && (
          <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 text-xs text-zinc-400">
            {selected.notes}
          </div>
        )}
        <button
          type="button"
          disabled={Boolean(deletingId)}
          onClick={() => deleteSession(selected)}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 px-2 text-sm font-bold text-red-300 focus-visible:outline-[#58c98b] disabled:opacity-50"
        >
          <Icons.Trash />
          {deletingId === selected.id ? "Excluindo..." : "Excluir do histórico"}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-sm font-black text-white uppercase font-mono">
          Histórico
        </h2>
        <p className="text-sm text-zinc-400">
          Seus treinos salvos, do mais recente ao mais antigo
        </p>
      </div>
      {completed.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-8 text-center text-xs text-zinc-500">
          Nenhum treino concluído ainda.
        </div>
      ) : (
        completed.map((session) => {
          const completedSets = session.session_exercises
            .flatMap((exercise) => exercise.session_sets)
            .filter((set) => set.completed)
          return (
            <div
              key={session.id}
              className="w-full text-left bg-zinc-950 border border-zinc-900 rounded-2xl p-4 hover:border-zinc-700 transition"
            >
              <button
                type="button"
                onClick={() => setSelected(session)}
                className="min-h-11 w-full rounded-lg text-left focus-visible:outline-[#58c98b]"
              >
                <div className="flex justify-between gap-3">
                  <div className="min-w-0 break-words">
                    <h3 className="text-sm font-bold text-white">
                      {session.day_name_snapshot}
                    </h3>
                    <p className="mt-1 text-sm text-zinc-400">
                      {session.cycle_name_snapshot}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-sm text-zinc-400">
                    {new Date(
                      session.completed_at || session.created_at,
                    ).toLocaleDateString("pt-BR")}
                  </span>
                </div>
                <p className="mt-3 font-mono text-sm text-[#58c98b]">
                  {session.session_exercises.length} exercícios •{" "}
                  {completedSets.length} séries •{" "}
                  {sessionVolume(session).toLocaleString("pt-BR", {
                    maximumFractionDigits: 1,
                  })}{" "}
                  kg • {durationLabel(session.duration_seconds)}
                </p>
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => deleteSession(session)}
                className="mt-2 flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-bold text-red-300 focus-visible:outline-[#58c98b] disabled:opacity-50"
              >
                <Icons.Trash />
                {deletingId === session.id ? "Excluindo..." : "Excluir"}
              </button>
            </div>
          )
        })
      )}
    </div>
  )
}
