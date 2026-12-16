import type { SessionExercise } from "./types"

export const exerciseKeyPrefix = "exercise-name:"

export const exerciseDisplayName = (name: string) =>
  name.trim().replace(/\s+/g, " ")

export const globalExerciseKey = (name: string) =>
  `${exerciseKeyPrefix}${exerciseDisplayName(name).toLocaleLowerCase("pt-BR").normalize("NFC")}`

export const hasExerciseSnapshotName = (exercise: SessionExercise) =>
  Boolean(exerciseDisplayName(exercise.exercise_name)) &&
  // The legacy backfill used this placeholder when the name could not be recovered.
  !(exercise.exercise_name === "Exercício removido" && exercise.reps_target === "—")
