import { supabase } from "./supabaseClient"

export { exerciseTargets } from "./exerciseTargets"
export { resolveExerciseGoalKey } from "./exerciseIdentity"

export type WeighIn = { id: string; recorded_on: string; weight_kg: number; created_at: string }
export type Goal = {
  id: string; kind: "weight" | "load"; exercise_key: string | null; exercise_label: string | null
  initial_kg: number | null; target_kg: number; completed_at: string | null; created_at: string
}
export const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 })
export const localDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
export const displayDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR")
export const periods = [["7d", "7 dias"], ["30d", "30 dias"], ["3m", "3 meses"], ["6m", "6 meses"], ["12m", "1 ano"], ["all", "Todo o histórico"]]
export function periodStart(period: string, now = new Date()) {
  if (period === "all") return ""
  const start = new Date(now)
  if (period.endsWith("d")) start.setDate(start.getDate() - Number.parseInt(period) + 1)
  else {
    const day = start.getDate()
    start.setDate(1)
    start.setMonth(start.getMonth() - Number.parseInt(period))
    const last = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
    start.setDate(Math.min(day, last))
  }
  return localDate(start)
}

export function goalProgress(goal: Goal, current: number | null) {
  if (current === null) return { percent: 0, reached: false }
  const target = Number(goal.target_kg)
  const start = Number(goal.initial_kg)
  const ratio = goal.kind === "weight" ? (current - start) / (target - start) : current / target
  return { percent: Math.max(0, Math.min(100, Math.floor(ratio * 100))), reached: ratio >= 1 }
}

export async function loadEvolution<T>(table: string, userId: string, order: string[]) {
  const rows: T[] = []
  for (let offset = 0;;) {
    let query = supabase.from(table).select("*").eq("user_id", userId)
    for (const column of order) query = query.order(column, { ascending: false })
    const { data, error } = await query.range(offset, offset + 199)
    if (error) throw error
    if (!data?.length) return rows
    rows.push(...data as T[])
    offset += data.length
  }
}
