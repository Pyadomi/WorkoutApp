import type { Session } from "./types"
import { buildExerciseHistories, completedSessions, sessionDate, sessionVolume, startOfWeek, validSets, weeklyMetrics } from "./workoutAnalytics"

export type SummaryPeriod = 4 | 8 | 12
type Trend = "positive" | "stable" | "frequency" | "lowerVolume" | "insufficient"

const shiftWeeks = (date: Date, weeks: number) => {
  const shifted = new Date(date)
  shifted.setDate(shifted.getDate() + weeks * 7)
  return shifted
}

const totals = (sessions: Session[]) => {
  const volume = sessions.reduce((sum, session) => sum + sessionVolume(session), 0)
  const sets = sessions.reduce((sum, session) => sum + session.session_exercises.reduce(
    (count, exercise) => count + validSets(exercise).length, 0,
  ), 0)
  return { workouts: sessions.length, volume, sets, averageVolume: sessions.length ? volume / sessions.length : 0 }
}

export function buildEvolutionSummary(sessions: Session[], period: SummaryPeriod, now = new Date()) {
  const start = shiftWeeks(startOfWeek(now), 1 - period)
  const previousStart = shiftWeeks(start, -period)
  const previousEnd = shiftWeeks(now, -period)
  const completed = [...new Map(completedSessions(sessions).filter((session) => sessionDate(session) <= now)
    .map((session) => [session.id, session] as const)).values()]
  const current = completed.filter((session) => sessionDate(session) >= start)
  const previous = completed.filter((session) => {
    const date = sessionDate(session)
    return date >= previousStart && date <= previousEnd
  })

  const histories = buildExerciseHistories(completed).map((history) => {
    let bestLoad = 0
    let bestReps = 0
    const comparisonEntries = history.entries.filter(({ date }) => date >= previousStart && date <= previousEnd)
    const previousBest = comparisonEntries.length ? {
      maxWeight: Math.max(...comparisonEntries.map(({ maxWeight }) => maxWeight)),
      maxReps: Math.max(...comparisonEntries.map(({ maxReps }) => maxReps)),
    } : null
    const entries = history.entries.flatMap((entry) => {
      const records = [
        ...(bestLoad > 0 && entry.maxWeight > bestLoad ? ["Carga"] : []),
        ...(bestReps > 0 && entry.maxReps > bestReps ? ["Repetições"] : []),
      ]
      bestLoad = Math.max(bestLoad, entry.maxWeight)
      bestReps = Math.max(bestReps, entry.maxReps)
      if (entry.date < start) return []
      // Epley: first repetition is the actual lifted load, not an estimate.
      const estimatedMax = Math.max(0, ...entry.sets.map(({ weight, reps }) =>
        reps === 1 ? weight : reps <= 10 ? weight * (1 + reps / 30) : 0,
      ))
      return [{ ...entry, estimatedMax: estimatedMax || null, records }]
    })
    return { ...history, entries, previousBest }
  }).filter(({ entries }) => entries.length)

  const recordCount = histories.reduce((sum, history) => sum +
    history.entries.reduce((count, entry) => count + entry.records.length, 0), 0)
  const currentTotals = totals(current)
  const previousTotals = totals(previous)
  const volumeChange = currentTotals.sets && previousTotals.sets
    ? currentTotals.averageVolume - previousTotals.averageVolume
    : null
  const trend: Trend = !previousTotals.workouts ? (recordCount ? "positive" : "insufficient")
    : currentTotals.workouts < previousTotals.workouts ? "frequency"
    : recordCount || (volumeChange !== null && volumeChange > 0.05) ? "positive"
    : volumeChange === null ? "insufficient"
    : volumeChange < -0.05 ? "lowerVolume" : "stable"

  return {
    start, current: currentTotals, previous: previousTotals, volumeChange, trend, histories, recordCount,
    weeks: weeklyMetrics(current, period, now),
  }
}
