import assert from "node:assert/strict"
import {
  exerciseTargets,
  globalExerciseKey,
  resolveExerciseGoalKey,
} from "./exerciseTargets"
import type { Cycle, Session, SessionExercise, SetData } from "./types"
import { previousExerciseSets, workoutStreakCount } from "./workoutAnalytics"

const cycle = (id: string, exerciseId: string, name: string): Cycle => ({
  id,
  name: `Ficha ${id}`,
  weeks: 1,
  user_id: "user",
  days: [
    {
      id: `day-${id}`,
      name: "Treino",
      exercises: [{ id: exerciseId, name, sets: 1, repsTarget: "8" }],
    },
  ],
})

const sessionExercise = (
  id: string,
  name: string,
  sets: SetData[],
): SessionExercise => ({
  id,
  session_id: `session-${id}`,
  original_exercise_id: `old-${id}`,
  exercise_name: name,
  planned_sets: sets.length,
  reps_target: "8",
  position: 0,
  session_sets: sets,
})

const session = (
  id: string,
  exercises: SessionExercise[],
  completed = true,
): Session => ({
  id,
  cycle_id: `deleted-cycle-${id}`,
  day_id: `deleted-day-${id}`,
  week: 1,
  completed,
  status: completed ? "completed" : "in_progress",
  user_id: "user",
  cycle_name_snapshot: "Ficha excluída",
  day_name_snapshot: "Treino",
  started_at: "2025-01-01T10:00:00Z",
  completed_at: completed ? "2025-01-01T11:00:00Z" : null,
  created_at: "2025-01-01T10:00:00Z",
  session_exercises: exercises,
})

const validSet = (weight: string): SetData => ({
  weight,
  reps: "8",
  completed: true,
})

const currentCycles = [
  cycle("b", "bench-b", "  SUPÍNO   Reto Barra "),
  cycle("c", "bench-c", "Supino Reto Barra"),
  cycle("legs", "hack", "Hack Squat"),
  cycle("legs-2", "squat", "Agachamento Livre"),
  cycle("chest", "dumbbell", "Supino Reto Halteres"),
]
const history = [
  session("a", [sessionExercise("a", "Supino Reto Barra", [validSet("80")])]),
  session("b", [sessionExercise("b", "supino reto barra", [validSet("90")])]),
  session("c", [sessionExercise("c", "SUPINO RÉTO BARRA", [validSet("85")])]),
  session("history-only", [
    sessionExercise("history-only", "Stiff / RDL", [validSet("100")]),
  ]),
  session("invalid", [
    sessionExercise("invalid", "Supino Reto Barra", [
      { weight: "999", reps: "8", completed: false },
      { weight: "998", reps: "0", completed: true },
    ]),
  ]),
  session(
    "unfinished",
    [sessionExercise("unfinished", "Supino Reto Barra", [validSet("997")])],
    false,
  ),
]

const targets = exerciseTargets(currentCycles, history)
const bench = targets.find(
  (target) => target.key === globalExerciseKey("Supino Reto Barra"),
)

assert.equal(bench?.best, 90, "usa a maior carga válida entre todas as fichas")
assert.equal(
  targets.filter((target) => target.key === bench?.key).length,
  1,
  "consolida o exercício repetido e normaliza caixa, espaços e acentos",
)
assert.ok(
  targets.some((target) => target.label === "Stiff / RDL" && target.best === 100),
  "oferece exercícios existentes apenas no histórico",
)
assert.notEqual(
  globalExerciseKey("Hack Squat"),
  globalExerciseKey("Agachamento Livre"),
)
assert.notEqual(
  globalExerciseKey("Supino Reto Barra"),
  globalExerciseKey("Supino Reto Halteres"),
)

const withoutOldCycle = exerciseTargets(currentCycles, history)
assert.equal(
  withoutOldCycle.find((target) => target.key === bench?.key)?.best,
  90,
  "mantém o histórico quando a ficha original não existe",
)
assert.equal(
  exerciseTargets(currentCycles, history).find(
    (target) => target.key === bench?.key,
  )?.best,
  90,
  "gera a mesma chave e o mesmo progresso após recarregar",
)
assert.equal(
  resolveExerciseGoalKey(
    JSON.stringify(["old-cycle", "old-day", "old-id", "Supino Reto Barra"]),
  ),
  globalExerciseKey("Supino Reto Barra"),
  "resolve metas com a chave legada sem exigir a migration",
)

console.log("exerciseTargets: 8 cenários validados")

const lift = (id: string, sets: SetData[]) => ({
  ...sessionExercise(id, "Supino", sets),
  original_exercise_id: "bench-shared-id",
})
const liveLift = lift("current", [])
const live = { ...session("live", [liveLift], false), started_at: "2025-01-04T12:00:00Z" }
const old = { ...session("old", [lift("old", [{ ...validSet("80"), set_number: 2 }])]), completed_at: "2025-01-01T11:00:00Z" }
const recent = { ...session("recent", [lift("recent", [
  { ...validSet("85"), set_number: 1 },
  { ...validSet("95"), set_number: 2, completed: false },
  { ...validSet("90"), set_number: 3 },
])]), completed_at: "2025-01-02T11:00:00Z" }
const newerOther = { ...session("other", [sessionExercise("other", "Supino", [validSet("200")])]), completed_at: "2025-01-03T11:00:00Z" }
const future = { ...recent, id: "future", completed_at: "2025-01-04T13:00:00Z" }
assert.deepEqual(previousExerciseSets([old, future, newerOther, recent, live], live, liveLift).map(({ set_number, weight }) => [set_number, weight]), [[1, "85"], [3, "90"]])
assert.deepEqual(previousExerciseSets([newerOther, future, live], live, liveLift), [])
assert.deepEqual(previousExerciseSets([recent], live, { ...liveLift, original_exercise_id: null }), [])
console.log("previousExerciseSets: sessão mais recente, ordem das séries e ausência de histórico validadas")

const streakSession = (id: string, completedAt: string): Session => ({
  ...session(id, []),
  completed_at: completedAt,
})
const streakNow = new Date("2025-01-10T12:00:00")
const streakHistory = [
  streakSession("old", "2024-12-29T12:00:00"),
  streakSession("one", "2025-01-02T12:00:00"),
  streakSession("two", "2025-01-06T12:00:00"),
  streakSession("three", "2025-01-10T08:00:00"),
]
assert.equal(workoutStreakCount(streakHistory, streakNow), 4, "mantém a sequência com intervalos de até quatro dias")
assert.equal(workoutStreakCount([streakSession("last", "2025-01-06T12:00:00")], streakNow), 1, "mantém o foguinho no quarto dia")
assert.equal(workoutStreakCount([streakSession("expired", "2025-01-05T12:00:00")], streakNow), 0, "encerra a sequência depois de quatro dias")
assert.equal(workoutStreakCount([
  streakSession("valid", "2025-01-10T08:00:00"),
  { ...streakSession("cancelled", "2025-01-10T09:00:00"), status: "cancelled", completed: false },
  { ...streakSession("running", "2025-01-10T10:00:00"), status: "in_progress", completed: false, completed_at: null },
], streakNow), 1, "ignora treinos cancelados e em andamento")
const repeated = streakSession("same-workout", "2025-01-10T08:00:00")
assert.equal(workoutStreakCount([repeated, repeated], streakNow), 1, "não contabiliza o mesmo treino mais de uma vez")
assert.equal(workoutStreakCount([streakSession("future", "2025-01-11T08:00:00")], streakNow), 0, "ignora datas futuras")
console.log("workoutStreakCount: 6 cenários validados")
