import type { Cycle, Session } from "./types"
import { completedSessions, validSets } from "./workoutAnalytics"
import { resolveExerciseIdentity, resolveExerciseSnapshotIdentity } from "./exerciseIdentity"

export function exerciseTargets(cycles: Cycle[], sessions: Session[]) {
  const options = new Map<
    string,
    { key: string; label: string; best: number | null }
  >()
  const put = (identity: NonNullable<ReturnType<typeof resolveExerciseIdentity>>, load: number | null) => {
    const { key, label } = identity
    const item = options.get(key)
    options.set(key, {
      key,
      label: item?.label ?? label,
      best:
        load === null
          ? (item?.best ?? null)
          : Math.max(item?.best ?? load, load),
    })
  }

  cycles.forEach((cycle) =>
    cycle.days.forEach((day) =>
      day.exercises.forEach((exercise) => {
        const identity = resolveExerciseIdentity(exercise.name)
        if (identity) put(identity, null)
      }),
    ),
  )
  completedSessions(sessions).forEach((session) =>
    session.session_exercises.forEach((exercise) => {
      const identity = resolveExerciseSnapshotIdentity(exercise)
      if (!identity) return
      const sets = validSets(exercise)
      put(
        identity,
        sets.length ? Math.max(...sets.map((set) => set.weight)) : null,
      )
    }),
  )

  return [...options.values()].sort((a, b) =>
    a.label.localeCompare(b.label, "pt-BR"),
  )
}
