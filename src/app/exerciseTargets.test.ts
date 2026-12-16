import assert from "node:assert/strict"
import { exerciseTargets } from "./exerciseTargets"
import { resolveExerciseGoalKey, resolveExerciseIdentity, resolveExerciseSnapshotIdentity } from "./exerciseIdentity"
import type { Cycle, Session, SessionExercise, SetData } from "./types"
import { buildExerciseHistories, previousExerciseSets, workoutStreakCount } from "./workoutAnalytics"
import { buildEvolutionSummary } from "./evolutionSummary"

const globalExerciseKey = (name: string) => resolveExerciseIdentity(name)?.key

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
  cycle("b", "bench-b", "  SUPINO   Reto Barra "),
  cycle("c", "bench-c", "Supino Reto Barra"),
  cycle("legs", "hack", "Hack Squat"),
  cycle("legs-2", "squat", "Agachamento Livre"),
  cycle("chest", "dumbbell", "Supino Reto Halteres"),
]
const history = [
  session("a", [sessionExercise("a", "Supino Reto Barra", [validSet("80")])]),
  session("b", [sessionExercise("b", "supino reto barra", [validSet("90")])]),
  session("c", [sessionExercise("c", "SUPINO RETO BARRA", [validSet("85")])]),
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
  "consolida o exercício repetido e normaliza caixa e espaços",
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

const summaryNow = new Date(2025, 1, 6, 12)
const summarySession = (id: string, month: number, day: number, sets: SetData[]) => ({
  ...session(id, [lift(id, sets)]),
  completed_at: new Date(2025, month - 1, day, 10).toISOString(),
})
const baseline = summarySession("baseline", 1, 3, [validSet("50")])
const excludedComparisonTail = summarySession("tail", 1, 10, [validSet("55")])
const improved = summarySession("improved", 2, 3, [validSet("60"), { ...validSet("200"), completed: false }])
const futureSummary = summarySession("future", 2, 7, [validSet("100")])
const input = [baseline, excludedComparisonTail, improved, improved, futureSummary, { ...improved, id: "cancelled", status: "cancelled" as const }]
const month = buildEvolutionSummary(input, 4, summaryNow)
assert.deepEqual(month.current, { workouts: 1, volume: 480, sets: 1, averageVolume: 480 })
assert.equal(month.previous.workouts, 1, "compara até o mesmo ponto do período anterior")
assert.equal(month.volumeChange, 80)
assert.equal(month.trend, "positive")
assert.equal(month.recordCount, 1)
assert.deepEqual(month.histories[0].entries[0].records, ["Carga"])
assert.equal(month.histories[0].entries[0].estimatedMax, 76)
assert.equal(month.weeks.reduce((sum, week) => sum + week.volume, 0), month.current.volume)
assert.equal(buildEvolutionSummary(input, 8, summaryNow).current.workouts, 3)
assert.equal(buildEvolutionSummary(input, 12, summaryNow).weeks.length, 12)
assert.equal(buildEvolutionSummary([improved], 4, summaryNow).trend, "insufficient")
assert.equal(buildEvolutionSummary([improved], 4, summaryNow).recordCount, 0)
assert.equal(buildEvolutionSummary([], 4, summaryNow).trend, "insufficient")
console.log("evolutionSummary: períodos, comparações, recordes, 1RM e totais validados")

const upper = cycle("upper", "upper-hack", "Hack Squat")
const lower = cycle("lower", "lower-hack", "  HACK\tSquat ")
upper.days[0].name = "Upper"
lower.days[0].name = "Lower"
upper.days[0].exercises.push({ id: "bench-1", name: "Supino Reto", sets: 4, repsTarget: "8" })
lower.days[0].exercises.push({ id: "bench-2", name: " supino  reto ", sets: 2, repsTarget: "12" })
const snapshot = (id: string, name: string, weight: string, originalId: string | null) => ({
  ...sessionExercise(id, name, [validSet(weight)]),
  original_exercise_id: originalId,
})
const deleted = {
  ...session("deleted", [
    snapshot("deleted-hack", "Hack Squat", "100", null),
    snapshot("deleted-bench", "Supino Reto", "60", "bench-1"),
  ]),
  completed_at: new Date(2025, 0, 3, 10).toISOString(),
}
const fresh = {
  ...session("fresh", [
    snapshot("new-hack", lower.days[0].exercises[0].name, "120", "lower-hack"),
    snapshot("second-hack", "hack squat", "110", "another-hack"),
    snapshot("new-bench", "SUPINO RETO", "75", "bench-2"),
    snapshot("renamed-bench", "Supino Inclinado", "160", "bench-1"),
    { ...snapshot("unnamed-1", "Exercício removido", "50", "unrelated-1"), reps_target: "—" },
    { ...snapshot("unnamed-2", "Exercício removido", "200", "unrelated-2"), reps_target: "—" },
  ]),
  cycle_id: lower.id,
  day_id: lower.days[0].id,
  day_name_snapshot: lower.days[0].name,
  completed_at: new Date(2025, 1, 3, 10).toISOString(),
}
const groupedSessions = [deleted, fresh, fresh]
const sourceBefore = structuredClone({ plans: [upper, lower], groupedSessions })
const groupedTargets = exerciseTargets([upper, lower], groupedSessions)
const groupedHistories = buildExerciseHistories(groupedSessions)
const hackKey = globalExerciseKey("Hack Squat")
const hackEntries = groupedHistories.find(({ key }) => key === hackKey)?.entries
assert.deepEqual(hackEntries?.map(({ sessionId, volume, sets }) => [sessionId, volume, sets.length]), [
  ["deleted", 800, 1], ["fresh", 1840, 2],
], "preserva todas as séries, com um ponto por treino e sem duplicar sessões")
assert.equal(groupedTargets.filter(({ key }) => key === hackKey).length, 1)
assert.equal(groupedTargets.find(({ key }) => key === hackKey)?.best, 120)
assert.equal(groupedHistories.find(({ key }) => key === hackKey)?.maxWeight?.previous, 100)
assert.deepEqual(groupedHistories.find(({ key }) => key === globalExerciseKey("Supino Reto"))?.entries.map(({ maxWeight }) => maxWeight), [60, 75])
assert.equal(groupedHistories.find(({ key }) => key === globalExerciseKey("Supino Inclinado"))?.maxWeight?.value, 160)
assert.equal(groupedHistories.filter(({ name }) => name === "Exercício removido").length, 2)
assert.equal(globalExerciseKey("Supino Reto"), globalExerciseKey("Supíno Reto"))
assert.notEqual(globalExerciseKey("Hack Squat"), globalExerciseKey("Hack-Squat"))
assert.equal(globalExerciseKey("Tração"), globalExerciseKey("TRAC\u0327A\u0303O"))
assert.equal(resolveExerciseGoalKey("exercise:supino reto", "Supíno Reto"), globalExerciseKey("Supíno Reto"))
const hackGoalKey = resolveExerciseGoalKey("exercise:hack squat", "Hack Squat")
assert.equal(groupedTargets.find(({ key }) => key === hackGoalKey)?.best, 120, "meta antiga usa o recorde consolidado")
const groupedSummary = buildEvolutionSummary(groupedSessions, 4, summaryNow)
const chartEntry = groupedSummary.histories.find(({ key }) => key === hackKey)
assert.equal(chartEntry?.previousBest?.maxWeight, 100)
assert.deepEqual(chartEntry?.entries.map(({ maxWeight, volume, records }) => [maxWeight, volume, records]), [[120, 1840, ["Carga"]]])
assert.equal(groupedSummary.current.sets, 6)
assert.deepEqual({ plans: [upper, lower], groupedSessions }, sourceBefore, "a leitura não altera fichas nem sessões")
upper.days[0].exercises[0] = { ...upper.days[0].exercises[0], name: "Hack Squat Pausado", sets: 5, repsTarget: "6", restSeconds: 90 }
assert.deepEqual(lower, sourceBefore.plans[1], "edição da prescrição permanece local à ficha")
assert.deepEqual(groupedSessions, sourceBefore.groupedSessions, "renomear ficha não reescreve o histórico")
assert.equal(exerciseTargets([upper], groupedSessions).find(({ key }) => key === hackKey)?.best, 120)
console.log("Identidade global: fichas, dias, metas legadas, snapshots, volume e recordes validados")

const lateralKey = globalExerciseKey("Elevação Lateral")
assert.equal(lateralKey, globalExerciseKey("  ELEVACAO\tLATERAL "))
assert.equal(lateralKey, globalExerciseKey("Elevac\u0327a\u0303o Lateral"))
for (const variant of ["HACK SQUAT", "Hack Squat", "HackSquat", "hacksquat"]) {
  assert.deepEqual(resolveExerciseIdentity(variant), { key: hackKey, label: "Hack Squat" })
}
const frontKey = globalExerciseKey("Front Squat")
assert.notEqual(frontKey, hackKey)
assert.notEqual(globalExerciseKey("Hack Squat ou Front Squat"), hackKey)
assert.equal(resolveExerciseGoalKey("exercise-name:elevação lateral"), lateralKey)
assert.equal(resolveExerciseGoalKey("exercise-name:hacksquat"), hackKey)
assert.equal(resolveExerciseGoalKey("exercise:hacksquat"), hackKey)
assert.equal(resolveExerciseGoalKey(JSON.stringify(["cycle", "day", "id", "HackSquat"])), hackKey)

const affectedSessionId = "3737d5b2-fe16-406c-929f-f038a5d5a456"
const correctedSnapshot = {
  ...snapshot("b2e1585d-dd50-4c23-a6ac-0f192dd70d68", "Hack Squat ou Front Squat", "140", "200de14d-af79-4177-bdd0-0232c2d76825"),
  session_id: affectedSessionId,
}
const otherSnapshot = { ...correctedSnapshot, id: "another-row", session_sets: [validSet("300")] }
assert.equal(resolveExerciseSnapshotIdentity(correctedSnapshot)?.key, hackKey)
assert.equal(resolveExerciseSnapshotIdentity(otherSnapshot)?.key, globalExerciseKey(otherSnapshot.exercise_name))
assert.equal(resolveExerciseSnapshotIdentity({ ...correctedSnapshot, exercise_name: "Front Squat" })?.key, frontKey)
assert.notEqual(resolveExerciseSnapshotIdentity({ ...correctedSnapshot, session_id: "another-session" })?.key, hackKey)

const aliasBaseline = {
  ...session("alias-baseline", [
    snapshot("old-lateral", "Elevacao Lateral", "8", null),
    snapshot("old-hack-alias", "hacksquat", "110", null),
  ]),
  completed_at: new Date(2025, 1, 1, 10).toISOString(),
}
const aliasRecent = {
  ...session(affectedSessionId, [
    correctedSnapshot,
    otherSnapshot,
    snapshot("legitimate-front", "Front Squat", "180", null),
    snapshot("recent-lateral", "Elevação Lateral", "10", null),
  ]),
  completed_at: new Date(2025, 1, 3, 10).toISOString(),
}
const aliasSessions = [aliasBaseline, aliasRecent, aliasRecent]
const aliasSessionsBefore = structuredClone(aliasSessions)
const aliasSummary = buildEvolutionSummary(aliasSessions, 4, summaryNow)
const aliasTargets = exerciseTargets([cycle("alias-plan", "alias-hack", "HackSquat")], aliasSessions)
const hackHistory = aliasSummary.histories.find(({ key }) => key === hackKey)
assert.equal(hackHistory?.name, "Hack Squat")
assert.deepEqual(hackHistory?.entries.map(({ maxWeight, volume, records }) => [maxWeight, volume, records]), [
  [110, 880, []], [140, 1120, ["Carga"]],
])
assert.deepEqual(aliasSummary.histories.find(({ key }) => key === lateralKey)?.entries.map(({ maxWeight }) => maxWeight), [8, 10])
assert.equal(aliasSummary.histories.find(({ key }) => key === frontKey)?.maxWeight?.value, 180)
assert.deepEqual(aliasTargets.find(({ key }) => key === resolveExerciseGoalKey("exercise-name:hacksquat")), {
  key: hackKey, label: "Hack Squat", best: 140,
})
assert.equal(aliasSummary.recordCount, 2)
assert.equal(aliasSummary.current.sets, 6)
assert.equal(aliasSummary.current.volume, 5984)
assert.deepEqual(aliasSessions, aliasSessionsBefore)
console.log("Normalização, aliases, correção pontual e reaproveitamento dos dados de evolução validados")
