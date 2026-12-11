import { useMemo, useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { Session } from "../types"
import {
  buildExerciseHistories,
  completedSessions,
  completedWeekComparison,
  percentDifference,
  sessionDate,
  sessionVolume,
  weeklyMetrics,
} from "../workoutAnalytics"
import { WorkoutHistory } from "./WorkoutHistory"

interface EvolutionDashboardProps {
  sessions: Session[]
  onDelete: (session: Session) => Promise<boolean>
  view: "evolution" | "history"
  onViewChange: (view: "evolution" | "history") => void
}

const formatNumber = (value: number) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value)

const shortDate = (date: Date) =>
  date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })

const Difference = ({
  current,
  previous,
  suffix = "",
}: {
  current: number
  previous: number
  suffix?: string
}) => {
  const percent = percentDifference(current, previous)
  return (
    <div>
      <p className="text-base font-black text-white">
        {formatNumber(current)}
        {suffix}
      </p>
      <p className="mt-0.5 text-[9px] text-zinc-500">
        anterior: {formatNumber(previous)}
        {suffix}
        {percent === null
          ? " · sem base comparável"
          : ` · ${percent > 0 ? "+" : ""}${formatNumber(percent)}%`}
      </p>
    </div>
  )
}

export function EvolutionDashboard({
  sessions,
  onDelete,
  view,
  onViewChange,
}: EvolutionDashboardProps) {
  const [period, setPeriod] = useState(12)
  const histories = useMemo(() => buildExerciseHistories(sessions), [sessions])
  const [selectedKey, setSelectedKey] = useState("")
  const selected =
    histories.find((history) => history.key === selectedKey) || histories[0]

  const completed = useMemo(() => completedSessions(sessions), [sessions])
  const weeks = useMemo(
    () => weeklyMetrics(completed, period),
    [completed, period],
  )
  const periodStart = weeks[0]?.start
  const periodSessions = periodStart
    ? completed.filter((session) => sessionDate(session) >= periodStart)
    : completed
  const volume = periodSessions.reduce(
    (sum, session) => sum + sessionVolume(session),
    0,
  )
  const comparison = useMemo(
    () => completedWeekComparison(completed),
    [completed],
  )
  const exerciseChart =
    selected?.entries
      .filter((entry) => !periodStart || entry.date >= periodStart)
      .map((entry) => ({
        date: shortDate(entry.date),
        carga: entry.maxWeight,
        repeticoes: entry.maxReps,
      })) || []
  const exerciseWeekMetric = (start: Date) => {
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    const entries =
      selected?.entries.filter(
        (entry) => entry.date >= start && entry.date < end,
      ) || []
    return {
      weight: entries.length
        ? Math.max(...entries.map((entry) => entry.maxWeight))
        : 0,
      reps: entries.length
        ? Math.max(...entries.map((entry) => entry.maxReps))
        : 0,
    }
  }
  const currentExerciseWeek = exerciseWeekMetric(comparison.current.start)
  const previousExerciseWeek = exerciseWeekMetric(comparison.previous.start)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
        <button
          type="button"
          onClick={() => onViewChange("evolution")}
          aria-pressed={view === "evolution"}
          className={`min-h-11 rounded-lg px-2 text-sm font-bold focus-visible:outline-[#58c98b] ${
            view === "evolution" ? "bg-[#22a05e] text-black" : "text-zinc-500"
          }`}
        >
          EVOLUÇÃO
        </button>
        <button
          type="button"
          onClick={() => onViewChange("history")}
          aria-pressed={view === "history"}
          className={`min-h-11 rounded-lg px-2 text-sm font-bold focus-visible:outline-[#58c98b] ${
            view === "history" ? "bg-[#22a05e] text-black" : "text-zinc-500"
          }`}
        >
          HISTÓRICO
        </button>
      </div>

      {view === "history" ? (
        <WorkoutHistory sessions={sessions} onDelete={onDelete} />
      ) : (
        <>
          <header className="flex items-end justify-between gap-3">
            <div>
              <h2 className="font-mono text-sm font-black uppercase text-white">
                Evolução
              </h2>
              <p className="mt-1 text-[10px] text-zinc-500">
                Desempenho calculado a partir das séries registradas.
              </p>
            </div>
            <label className="text-right">
              <span className="mb-1 block text-[8px] uppercase text-zinc-600">
                Período
              </span>
              <select
                value={period}
                onChange={(event) => setPeriod(Number(event.target.value))}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-[10px] font-bold text-zinc-300 outline-none"
              >
                <option value={4}>4 semanas</option>
                <option value={8}>8 semanas</option>
                <option value={12}>12 semanas</option>
                <option value={26}>6 meses</option>
                <option value={52}>12 meses</option>
              </select>
            </label>
          </header>

          <section className="grid grid-cols-2 gap-2">
            {[
              ["Treinos", periodSessions.length],
              ["Volume", `${formatNumber(volume)} kg`],
              ["Exercícios", histories.length],
              [
                "Frequência",
                `${formatNumber(periodSessions.length / Math.max(period, 1))}/sem`,
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-zinc-900 bg-zinc-950 p-3"
              >
                <p className="text-[8px] font-bold uppercase text-zinc-600">
                  {label}
                </p>
                <p className="mt-1 text-lg font-black text-white">{value}</p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4">
            <h3 className="text-xs font-black uppercase text-white">
              Volume semanal
            </h3>
            <p className="mt-1 text-[9px] text-zinc-500">
              Soma de carga × repetições das séries válidas.
            </p>
            {weeks.some((week) => week.volume > 0) ? (
              <div className="mt-4 h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeks}>
                    <CartesianGrid stroke="#27272a" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "#71717a", fontSize: 8 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis tick={{ fill: "#71717a", fontSize: 8 }} width={38} />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid #3f3f46",
                        borderRadius: 10,
                        fontSize: 11,
                      }}
                      formatter={(value: number) => [
                        `${formatNumber(value)} kg`,
                        "Volume",
                      ]}
                    />
                    <Bar
                      dataKey="volume"
                      fill="#22a05e"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-zinc-900 p-4 text-center text-xs text-zinc-500">
                Não há séries com carga e repetições suficientes neste período.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4">
            <h3 className="text-xs font-black uppercase text-white">
              Frequência semanal
            </h3>
            {weeks.some((week) => week.workouts > 0) ? (
              <div className="mt-4 h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeks}>
                    <CartesianGrid stroke="#27272a" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "#71717a", fontSize: 8 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#71717a", fontSize: 8 }}
                      width={24}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#18181b",
                        border: "1px solid #3f3f46",
                        borderRadius: 10,
                        fontSize: 11,
                      }}
                    />
                    <Bar
                      dataKey="workouts"
                      name="Treinos"
                      fill="#22a05e"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="mt-4 text-center text-xs text-zinc-500">
                Nenhum treino concluído no período.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4">
            <p className="text-[9px] font-bold uppercase text-[#22a05e]">
              Comparação justa
            </p>
            <h3 className="mt-1 text-xs font-black uppercase text-white">
              Duas últimas semanas completas
            </h3>
            <p className="mt-1 text-[9px] text-zinc-500">
              {comparison.current.start.toLocaleDateString("pt-BR")} contra{" "}
              {comparison.previous.start.toLocaleDateString("pt-BR")}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-zinc-900 p-3">
                <p className="mb-1 text-[8px] uppercase text-zinc-600">
                  Treinos
                </p>
                <Difference
                  current={comparison.current.workouts}
                  previous={comparison.previous.workouts}
                />
              </div>
              <div className="rounded-xl bg-zinc-900 p-3">
                <p className="mb-1 text-[8px] uppercase text-zinc-600">
                  Volume
                </p>
                <Difference
                  current={comparison.current.volume}
                  previous={comparison.previous.volume}
                  suffix=" kg"
                />
              </div>
              <div className="rounded-xl bg-zinc-900 p-3">
                <p className="mb-1 text-[8px] uppercase text-zinc-600">
                  Carga máxima
                </p>
                <Difference
                  current={currentExerciseWeek.weight}
                  previous={previousExerciseWeek.weight}
                  suffix=" kg"
                />
              </div>
              <div className="rounded-xl bg-zinc-900 p-3">
                <p className="mb-1 text-[8px] uppercase text-zinc-600">
                  Repetições máximas
                </p>
                <Difference
                  current={currentExerciseWeek.reps}
                  previous={previousExerciseWeek.reps}
                  suffix=" reps"
                />
              </div>
            </div>
            <p className="mt-2 text-[8px] text-zinc-600">
              Carga e repetições referem-se a{" "}
              {selected?.name || "nenhum exercício selecionado"}.
            </p>
          </section>

          <section className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4">
            <h3 className="text-xs font-black uppercase text-white">
              Evolução por exercício
            </h3>
            {histories.length ? (
              <>
                <select
                  value={selected?.key || ""}
                  onChange={(event) => setSelectedKey(event.target.value)}
                  className="mt-3 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[#22a05e]"
                >
                  {histories.map((history) => (
                    <option key={history.key} value={history.key}>
                      {history.name}
                    </option>
                  ))}
                </select>
                {exerciseChart.length >= 2 ? (
                  <div className="mt-4 h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={exerciseChart}>
                        <CartesianGrid stroke="#27272a" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: "#71717a", fontSize: 8 }}
                        />
                        <YAxis
                          tick={{ fill: "#71717a", fontSize: 8 }}
                          width={28}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "#18181b",
                            border: "1px solid #3f3f46",
                            borderRadius: 10,
                            fontSize: 11,
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="carga"
                          name="Carga (kg)"
                          stroke="#22a05e"
                          strokeWidth={2}
                        />
                        <Line
                          type="monotone"
                          dataKey="repeticoes"
                          name="Repetições"
                          stroke="#a1a1aa"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl bg-zinc-900 p-4 text-center text-xs text-zinc-500">
                    São necessários registros em pelo menos duas sessões no
                    período para exibir a evolução.
                  </p>
                )}

                {selected && (
                  <div className="mt-4 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-zinc-900 p-3">
                        <p className="text-[8px] uppercase text-zinc-600">
                          Maior carga
                        </p>
                        <p className="mt-1 font-black text-white">
                          {selected.maxWeight
                            ? `${formatNumber(selected.maxWeight.value)} kg`
                            : "—"}
                        </p>
                      </div>
                      <div className="rounded-xl bg-zinc-900 p-3">
                        <p className="text-[8px] uppercase text-zinc-600">
                          Mais repetições
                        </p>
                        <p className="mt-1 font-black text-white">
                          {selected.maxReps
                            ? `${selected.maxReps.value} reps`
                            : "—"}
                        </p>
                      </div>
                    </div>
                    <h4 className="pt-2 text-[9px] font-black uppercase text-zinc-400">
                      Histórico individual
                    </h4>
                    {[...selected.entries].reverse().map((entry) => (
                      <article
                        key={entry.sessionId}
                        className="rounded-xl border border-zinc-900 bg-zinc-900/50 p-3"
                      >
                        <div className="flex justify-between gap-3">
                          <div>
                            <p className="text-xs font-bold text-white">
                              {entry.sessionName}
                            </p>
                            <p className="text-[9px] text-zinc-500">
                              {entry.date.toLocaleString("pt-BR")}
                            </p>
                          </div>
                          <p className="text-right font-mono text-[10px] text-[#22a05e]">
                            {formatNumber(entry.volume)} kg
                            <span className="block text-[8px] text-zinc-600">
                              volume
                            </span>
                          </p>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {entry.sets.map((set) => (
                            <span
                              key={`${entry.sessionId}-${set.setNumber}`}
                              className="rounded-md bg-zinc-950 px-2 py-1 font-mono text-[9px] text-zinc-300"
                            >
                              {formatNumber(set.weight)} kg × {set.reps}
                            </span>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="mt-3 rounded-xl bg-zinc-900 p-4 text-center text-xs text-zinc-500">
                Conclua treinos com séries registradas para acompanhar seus
                exercícios.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4">
            <h3 className="text-xs font-black uppercase text-white">
              Recordes pessoais
            </h3>
            {histories.length ? (
              <div className="mt-3 space-y-2">
                {histories.map((history) => (
                  <button
                    type="button"
                    key={history.key}
                    onClick={() => {
                      setSelectedKey(history.key)
                      document.querySelector("select")?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      })
                    }}
                    className="w-full rounded-xl bg-zinc-900 p-3 text-left"
                  >
                    <p className="text-xs font-bold text-white">
                      {history.name}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-zinc-500">
                      {history.maxWeight && (
                        <span>
                          Carga:{" "}
                          <strong className="text-[#22a05e]">
                            {formatNumber(history.maxWeight.value)} kg
                          </strong>{" "}
                          em {shortDate(history.maxWeight.date)}
                          {history.maxWeight.previous !== null &&
                            ` · anterior ${formatNumber(history.maxWeight.previous)} kg`}
                        </span>
                      )}
                      {history.maxReps && (
                        <span>
                          Reps:{" "}
                          <strong className="text-[#22a05e]">
                            {history.maxReps.value}
                          </strong>{" "}
                          em {shortDate(history.maxReps.date)}
                          {history.maxReps.previous !== null &&
                            ` · anterior ${history.maxReps.previous}`}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-zinc-500">
                Nenhum recorde disponível.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
