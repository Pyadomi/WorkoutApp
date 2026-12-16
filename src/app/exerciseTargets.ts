import type { Cycle, Session } from "./types"
import { completedSessions, validSets } from "./workoutAnalytics"
import { exerciseDisplayName, exerciseKeyPrefix, globalExerciseKey, hasExerciseSnapshotName } from "./exerciseIdentity"

export { globalExerciseKey } from "./exerciseIdentity"

export function resolveExerciseGoalKey(key: string | null, label?: string | null) {
  if (!key || key.startsWith(exerciseKeyPrefix)) return key
  // The previous global key stripped accents; recover the spelling from the saved label.
  if (key.startsWith("exercise:")) return label?.trim() ? globalExerciseKey(label) : key
  try {
    const legacy = JSON.parse(key)
    return Array.isArray(legacy) && typeof legacy[3] === "string" && legacy[3].trim()
      ? globalExerciseKey(legacy[3])
      : key
  } catch {
    return key
  }
}

export function exerciseTargets(cycles: Cycle[], sessions: Session[]) {
  const options = new Map<
    string,
    { key: string; label: string; best: number | null }
  >()
  const put = (name: string, load: number | null) => {
    const label = exerciseDisplayName(name)
    if (!label) return
    const key = globalExerciseKey(label)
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
      day.exercises.forEach((exercise) => put(exercise.name, null)),
    ),
  )
  completedSessions(sessions).forEach((session) =>
    session.session_exercises.forEach((exercise) => {
      if (!hasExerciseSnapshotName(exercise)) return
      const sets = validSets(exercise)
      put(
        exercise.exercise_name,
        sets.length ? Math.max(...sets.map((set) => set.weight)) : null,
      )
    }),
  )

  return [...options.values()].sort((a, b) =>
    a.label.localeCompare(b.label, "pt-BR"),
  )
}
