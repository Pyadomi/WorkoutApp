import type { Session, SessionExercise, SetData } from "./types"
import { exerciseDisplayName, resolveExerciseSnapshotIdentity } from "./exerciseIdentity"

export interface ValidSet {
  weight: number
  reps: number
  setNumber: number
}

export interface ExerciseEntry {
  sessionId: string
  date: Date
  sessionName: string
  sets: ValidSet[]
  maxWeight: number
  maxReps: number
  totalReps: number
  volume: number
}

export interface PerformanceRecord {
  value: number
  date: Date
  previous: number | null
}

export interface ExerciseHistory {
  key: string
  name: string
  entries: ExerciseEntry[]
  maxWeight: PerformanceRecord | null
  maxReps: PerformanceRecord | null
}

export interface WeeklyMetric {
  key: string
  label: string
  start: Date
  workouts: number
  volume: number
}

export interface WeekComparison {
  current: WeeklyMetric
  previous: WeeklyMetric
}

export const completedSessions = (sessions: Session[]) =>
  sessions.filter(
    (session) =>
      session.status === "completed" &&
      session.completed &&
      Boolean(session.completed_at),
  )

export const sessionDate = (session: Session) =>
  new Date(session.completed_at || session.date || session.created_at)

export const workoutSessionMetrics = (session: Session) => {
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

const dayInUserTimezone = (date: Date) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) /
  (24 * 60 * 60 * 1000)

export function workoutStreakCount(
  sessions: Session[],
  now = new Date(),
  toleranceDays = 4,
) {
  const unique = new Map<string, Date>()
  completedSessions(sessions).forEach((session) => {
    const date = sessionDate(session)
    if (!Number.isFinite(date.getTime()) || date > now) return
    const current = unique.get(session.id)
    if (!current || date > current) unique.set(session.id, date)
  })

  const dates = [...unique.values()].sort(
    (a, b) => a.getTime() - b.getTime(),
  )
  if (!dates.length) return 0
  if (
    dayInUserTimezone(now) - dayInUserTimezone(dates[dates.length - 1]) >
    toleranceDays
  ) {
    return 0
  }

  let count = 1
  for (let index = dates.length - 1; index > 0; index--) {
    const gap =
      dayInUserTimezone(dates[index]) -
      dayInUserTimezone(dates[index - 1])
    if (gap > toleranceDays) break
    count++
  }
  return count
}

export function previousExerciseSets(sessions: Session[], active: Session, exercise: SessionExercise): SetData[] {
  if (!exercise.original_exercise_id) return []
  const latest = completedSessions(sessions)
    .filter((session) => session.id !== active.id && sessionDate(session).getTime() <= new Date(active.started_at).getTime())
    .sort((a, b) => sessionDate(b).getTime() - sessionDate(a).getTime())
    .flatMap((session) => session.session_exercises)
    .find((candidate) => candidate.original_exercise_id === exercise.original_exercise_id &&
      candidate.session_sets.some((set) => set.completed))
  return latest?.session_sets.filter((set) => set.completed) ?? []
}

export const validSets = (exercise: SessionExercise): ValidSet[] =>
  exercise.session_sets.flatMap((set) => {
    const weight = Number(set.weight)
    const reps = Number(set.reps)
    if (
      !set.completed ||
      set.weight === null ||
      set.weight === undefined ||
      set.weight === "" ||
      !Number.isFinite(weight) ||
      weight < 0 ||
      !Number.isInteger(reps) ||
      reps <= 0
    ) {
      return []
    }
    return [
      {
        weight,
        reps,
        setNumber: set.set_number || 0,
      },
    ]
  })

export const sessionVolume = (session: Session) =>
  session.session_exercises.reduce(
    (total, exercise) =>
      total +
      validSets(exercise).reduce(
        (exerciseTotal, set) => exerciseTotal + set.weight * set.reps,
        0,
      ),
    0,
  )

export const exerciseVolume = (sets: ValidSet[]) =>
  sets.reduce((total, set) => total + set.weight * set.reps, 0)

const recordFor = (
  entries: ExerciseEntry[],
  field: "maxWeight" | "maxReps",
) => {
  const ordered = [...entries].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  )
  let best = -1
  let record: PerformanceRecord | null = null
  ordered.forEach((entry) => {
    const value = entry[field]
    if (value > best) {
      record = {
        value,
        date: entry.date,
        previous: best >= 0 ? best : null,
      }
      best = value
    }
  })
  return record
}

export const buildExerciseHistories = (
  sessions: Session[],
): ExerciseHistory[] => {
  const histories = new Map<string, {
    name: string
    entries: ExerciseEntry[]
  }>()

  const uniqueSessions = new Map(completedSessions(sessions).map((session) => [session.id, session]))
  uniqueSessions.forEach((session) => {
    const sessionGroups = new Map<string, { name: string; sets: ValidSet[] }>()
    session.session_exercises.forEach((exercise) => {
      const sets = validSets(exercise)
      if (!sets.length) return

      // Only fall back to a legacy reference when there is no recoverable name.
      const identity = resolveExerciseSnapshotIdentity(exercise)
      const key = identity?.key ??
        `legacy-exercise:${JSON.stringify([session.user_id, exercise.original_exercise_id || exercise.id])}`
      const group = sessionGroups.get(key) ?? {
        name: identity?.label ?? (exerciseDisplayName(exercise.exercise_name) || "Exercício removido"),
        sets: [],
      }
      group.sets.push(...sets)
      sessionGroups.set(key, group)
    })
    sessionGroups.forEach(({ name, sets }, key) => {
      const current = histories.get(key) || {
        name,
        entries: [],
      }
      current.entries.push({
        sessionId: session.id,
        date: sessionDate(session),
        sessionName: session.day_name_snapshot,
        sets,
        maxWeight: Math.max(...sets.map((set) => set.weight)),
        maxReps: Math.max(...sets.map((set) => set.reps)),
        totalReps: sets.reduce((sum, set) => sum + set.reps, 0),
        volume: exerciseVolume(sets),
      })
      histories.set(key, current)
    })
  })

  return Array.from(histories, ([key, history]) => {
    const entries = history.entries.sort(
      (a, b) => a.date.getTime() - b.date.getTime(),
    )
    return {
      key,
      ...history,
      entries,
      maxWeight: recordFor(entries, "maxWeight"),
      maxReps: recordFor(entries, "maxReps"),
    }
  }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
}

export const startOfWeek = (date: Date) => {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  const day = result.getDay()
  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1))
  return result
}

const weekLabel = (start: Date) =>
  start.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })

const metricForWeek = (sessions: Session[], start: Date): WeeklyMetric => {
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  const inWeek = completedSessions(sessions).filter((session) => {
    const date = sessionDate(session)
    return date >= start && date < end
  })
  return {
    key: start.toISOString().slice(0, 10),
    label: weekLabel(start),
    start,
    workouts: inWeek.length,
    volume: inWeek.reduce((sum, session) => sum + sessionVolume(session), 0),
  }
}

export const weeklyMetrics = (
  sessions: Session[],
  weeks: number,
  now = new Date(),
): WeeklyMetric[] => {
  const current = startOfWeek(now)
  return Array.from({ length: weeks }, (_, index) => {
    const start = new Date(current)
    start.setDate(start.getDate() - (weeks - index - 1) * 7)
    return metricForWeek(sessions, start)
  })
}

export const completedWeekComparison = (
  sessions: Session[],
): WeekComparison => {
  const thisWeek = startOfWeek(new Date())
  const currentStart = new Date(thisWeek)
  currentStart.setDate(currentStart.getDate() - 7)
  const previousStart = new Date(currentStart)
  previousStart.setDate(previousStart.getDate() - 7)
  return {
    current: metricForWeek(sessions, currentStart),
    previous: metricForWeek(sessions, previousStart),
  }
}

export const percentDifference = (current: number, previous: number) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null

export const completedSetCount = (session: Session) =>
  session.session_exercises.reduce(
    (count, exercise) =>
      count +
      exercise.session_sets.filter((set: SetData) => set.completed).length,
    0,
  )
