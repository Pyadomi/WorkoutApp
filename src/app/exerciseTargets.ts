import type { Cycle, Session } from "./types"
import { completedSessions, validSets } from "./workoutAnalytics"

const GLOBAL_EXERCISE_PREFIX = "exercise:"

export const exerciseDisplayName = (name: string) =>
  name.trim().replace(/\s+/g, " ")

export const normalizeExerciseName = (name: string) =>
  exerciseDisplayName(name)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")

export const globalExerciseKey = (name: string) =>
  `${GLOBAL_EXERCISE_PREFIX}${normalizeExerciseName(name)}`

export function resolveExerciseGoalKey(key: string | null) {
  if (!key || key.startsWith(GLOBAL_EXERCISE_PREFIX)) return key
  try {
    const legacy = JSON.parse(key)
    return Array.isArray(legacy) && typeof legacy[3] === "string"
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
