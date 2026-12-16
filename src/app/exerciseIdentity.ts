import type { SessionExercise } from "./types"

const exerciseKeyPrefix = "exercise-name:"
const legacyKeyPrefix = "exercise:"
const aliases = new Map([
  ["hack squat", "Hack Squat"],
  ["hacksquat", "Hack Squat"],
])

export const exerciseDisplayName = (name: string) =>
  name.trim().replace(/\s+/g, " ")

const normalizeExerciseName = (name: string) =>
  name.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu, "")

export function resolveExerciseIdentity(name: string) {
  const display = exerciseDisplayName(name)
  const normalized = normalizeExerciseName(display)
  if (!normalized) return null
  const alias = aliases.get(normalized)
  return {
    key: `${exerciseKeyPrefix}${alias ? normalizeExerciseName(alias) : normalized}`,
    label: alias ?? display,
  }
}

export function resolveExerciseGoalKey(key: string | null, label?: string | null) {
  if (!key) return key
  // Re-resolve existing keys written before diacritic stripping and alias support.
  if (key.startsWith(exerciseKeyPrefix)) {
    return resolveExerciseIdentity(key.slice(exerciseKeyPrefix.length))?.key ?? key
  }
  if (key.startsWith(legacyKeyPrefix)) {
    const name = label?.trim() || key.slice(legacyKeyPrefix.length)
    return resolveExerciseIdentity(name)?.key ?? key
  }
  try {
    const legacy = JSON.parse(key)
    if (Array.isArray(legacy) && typeof legacy[3] === "string") {
      return resolveExerciseIdentity(legacy[3])?.key ?? key
    }
  } catch { /* Leave unrecognized keys intact. */ }
  return key
}

export function resolveExerciseSnapshotIdentity(exercise: SessionExercise) {
  // Verified against the Lower session and the original exercise in its plan.
  // Classify only this historical row; neither the snapshot nor the plan is rewritten.
  if (exercise.id === "b2e1585d-dd50-4c23-a6ac-0f192dd70d68" &&
      exercise.session_id === "3737d5b2-fe16-406c-929f-f038a5d5a456" &&
      exercise.original_exercise_id === "200de14d-af79-4177-bdd0-0232c2d76825" &&
      exercise.exercise_name === "Hack Squat ou Front Squat") {
    return resolveExerciseIdentity("Hack Squat")
  }
  // The legacy backfill used this placeholder when the name could not be recovered.
  if (exercise.exercise_name === "Exercício removido" && exercise.reps_target === "—") return null
  return resolveExerciseIdentity(exercise.exercise_name)
}
