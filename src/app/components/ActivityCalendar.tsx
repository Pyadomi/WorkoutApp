import { useEffect, useMemo, useState } from "react"
import { supabase } from "../supabaseClient"

interface ActivityDay {
  activity_date: string
  workout_count: number
}

interface ActivityCalendarProps {
  profileId: string
}

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

const intensityClass = (count: number) => {
  if (count === 0) return "bg-zinc-900 border-zinc-800"
  if (count === 1) return "bg-[#174f33] border-[#226b46]"
  if (count === 2) return "bg-[#1b7547] border-[#238d57]"
  if (count === 3) return "bg-[#229955] border-[#2aae65]"
  return "bg-[#34c875] border-[#49d98a]"
}

export function ActivityCalendar({ profileId }: ActivityCalendarProps) {
  const [activity, setActivity] = useState<ActivityDay[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<ActivityDay | null>(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setLoadError(false)
      const { data, error } = await supabase.rpc("get_profile_activity", {
        profile_user_id: profileId,
      })
      if (!active) return
      if (error) {
        console.error("Error loading public activity:", error)
        setLoadError(true)
      } else {
        setActivity(
          (data || []).map((item: ActivityDay) => ({
            ...item,
            workout_count: Number(item.workout_count),
          })),
        )
      }
      setLoading(false)
    }
    load()
    return () => {
      active = false
    }
  }, [profileId, attempt])

  const { weeks, total } = useMemo(() => {
    const counts = new Map(
      activity.map((item) => [item.activity_date, item.workout_count]),
    )
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const firstDay = new Date(today)
    firstDay.setFullYear(firstDay.getFullYear() - 1)
    firstDay.setDate(firstDay.getDate() + 1)
    const gridStart = new Date(firstDay)
    gridStart.setDate(gridStart.getDate() - gridStart.getDay())
    const allWeeks: Array<Array<{
      date: Date
      key: string
      count: number
      visible: boolean
    }>> = []
    const cursor = new Date(gridStart)
    while (cursor <= today) {
      const week = Array.from({ length: 7 }, () => {
        const date = new Date(cursor)
        const key = dateKey(date)
        cursor.setDate(cursor.getDate() + 1)
        return {
          date,
          key,
          count: counts.get(key) || 0,
          visible: date >= firstDay && date <= today,
        }
      })
      allWeeks.push(week)
    }
    return {
      weeks: allWeeks,
      total: activity.reduce((sum, item) => sum + item.workout_count, 0),
    }
  }, [activity])

  return (
    <section className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] font-bold uppercase text-[#22a05e]">
            Atividade
          </p>
          <h3 className="mt-1 text-sm font-black uppercase text-white">
            Últimos 12 meses
          </h3>
        </div>
        <p className="text-right font-mono text-[10px] text-zinc-400">
          <strong className="block text-base text-white">{loading || loadError ? "—" : total}</strong>
          treinos
        </p>
      </div>

      {loading ? (
        <p role="status" className="mt-4 text-sm text-zinc-400">Carregando atividade…</p>
      ) : loadError ? (
        <div className="mt-4 text-sm text-zinc-300">
          <p role="alert">Não foi possível carregar a atividade.</p>
          <button className="min-h-11 font-bold text-[#58c98b]" onClick={() => setAttempt((n) => n + 1)}>Tentar novamente</button>
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto pb-2">
            <div className="min-w-[720px]">
              <div className="ml-7 flex gap-[3px]">
                {weeks.map((week, index) => {
                  const firstOfMonth = week.find(
                    (day) => day.visible && day.date.getDate() <= 7,
                  )
                  return (
                    <span
                      key={week[0].key}
                      className="w-3 text-[8px] text-zinc-600"
                    >
                      {firstOfMonth &&
                      (index === 0 ||
                        firstOfMonth.date.getMonth() !==
                          weeks[index - 1][0].date.getMonth())
                        ? firstOfMonth.date
                            .toLocaleDateString("pt-BR", { month: "short" })
                            .replace(".", "")
                        : ""}
                    </span>
                  )
                })}
              </div>
              <div className="mt-1 flex gap-2">
                <div className="grid w-5 grid-rows-7 gap-[3px] text-[8px] leading-3 text-zinc-600">
                  <span />
                  <span>S</span>
                  <span />
                  <span>Q</span>
                  <span />
                  <span>S</span>
                  <span />
                </div>
                <div className="flex gap-[3px]">
                  {weeks.map((week) => (
                    <div
                      key={week[0].key}
                      className="grid grid-rows-7 gap-[3px]"
                    >
                      {week.map((day) =>
                        day.visible ? (
                          <button
                            key={day.key}
                            type="button"
                            title={`${day.date.toLocaleDateString("pt-BR")}: ${day.count} treino(s)`}
                            aria-label={`${day.date.toLocaleDateString("pt-BR")}: ${day.count} treino(s) concluído(s)`}
                            onClick={() =>
                              setSelected({
                                activity_date: day.key,
                                workout_count: day.count,
                              })
                            }
                            className={`h-3 w-3 rounded-[3px] border ${intensityClass(day.count)} focus:outline-none focus:ring-1 focus:ring-[#22a05e]`}
                          />
                        ) : (
                          <span key={day.key} className="h-3 w-3" />
                        ),
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10px] text-zinc-500">
              {selected
                ? `${new Date(`${selected.activity_date}T12:00:00`).toLocaleDateString("pt-BR")}: ${selected.workout_count} ${
                    selected.workout_count === 1
                      ? "treino concluído"
                      : "treinos concluídos"
                  }`
                : "Selecione um dia para ver a atividade."}
            </p>
            <div className="flex items-center gap-1 text-[8px] text-zinc-600">
              <span>Menos</span>
              {[0, 1, 2, 3, 4].map((level) => (
                <span
                  key={level}
                  className={`h-3 w-3 rounded-[3px] border ${intensityClass(level)}`}
                />
              ))}
              <span>Mais</span>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
