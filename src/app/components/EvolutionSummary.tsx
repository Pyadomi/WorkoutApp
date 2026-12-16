import { useRef, useState, type ReactNode } from "react"
import { Activity, ArrowRight, ChevronRight, TrendingUp } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { buildEvolutionSummary, type SummaryPeriod } from "../evolutionSummary"
import { localDate, type WeighIn } from "../bodyEvolution"
import type { Session } from "../types"
import { panel } from "./ForgeShell"

const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
const fmt = (n: number) => number.format(n)
const signed = (n: number) => `${n > 0 ? "+" : ""}${fmt(n)}`
const shortDate = (date: Date) => date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
const card = `${panel} min-w-0 rounded-2xl p-4`
const inset = "rounded-xl bg-forge-surface"
const tick = { fill: "#a1a1ab", fontSize: 12 }
const tooltip = { background: "#18181c", border: "1px solid #3f3f46", borderRadius: 10, fontSize: 14 }
type Summary = ReturnType<typeof buildEvolutionSummary>
const periods = [4, 8, 12] as const
const metrics = [
  { key: "estimatedMax", label: "1RM est.", name: "1RM estimado", unit: "kg" },
  { key: "maxWeight", label: "Carga máx.", name: "Carga máxima", unit: "kg" },
  { key: "volume", label: "Volume", name: "Volume", unit: "kg" },
  { key: "maxReps", label: "Reps", name: "Repetições máximas", unit: "reps" },
] as const
const trendLabels = {
  positive: "Tendência positiva",
  stable: "Evolução estável",
  frequency: "Atenção à consistência",
  lowerVolume: "Volume médio em queda",
  insufficient: "Sem dados suficientes",
} as const

function Segments<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void
}) {
  return <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-2xl bg-forge-surface p-1">
    {options.map((option) => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
      className={`min-h-11 min-w-0 rounded-xl px-1 text-sm font-bold ${value === option.value ? "bg-forge-positive text-forge-bg" : "text-forge-muted hover:text-white"}`}>
      {option.label}
    </button>)}
  </div>
}

function Empty({ children }: { children: ReactNode }) {
  return <p className={`${inset} p-3 text-sm text-forge-muted`}>{children}</p>
}

function Trend({ data }: { data: Summary }) {
  const { trend, recordCount, volumeChange, current, previous } = data
  const Icon = trend === "positive" ? TrendingUp : Activity
  const details = [
    ...(recordCount ? [`${recordCount} ${recordCount === 1 ? "recorde pessoal" : "recordes pessoais"} no período.`] : []),
    ...(volumeChange !== null ? [`${signed(volumeChange)} kg de volume médio por treino frente ao período anterior.`] : []),
    ...(trend === "frequency" ? [`${current.workouts} treinos neste período, contra ${previous.workouts} no anterior.`] : []),
  ]
  return <section className={`${card} space-y-2 ${trend === "positive" ? "border-forge-positive/40" : ""}`} aria-labelledby="evolution-trend">
    <h2 id="evolution-trend" className={`flex items-center gap-2 text-sm font-extrabold ${trend === "positive" ? "text-forge-positive" : "text-white"}`}>
      <Icon size={17} aria-hidden="true" /> {trendLabels[trend]}
    </h2>
    <p className="text-sm text-zinc-300">{details.join(" ") || (current.workouts
      ? "Ainda não há uma base comparável para avaliar sua evolução neste intervalo."
      : "Conclua treinos para acompanhar sua evolução neste intervalo.")}</p>
  </section>
}

function ExerciseProgress({ histories }: { histories: Summary["histories"] }) {
  const [selectedKey, setSelectedKey] = useState("")
  const [metric, setMetric] = useState<(typeof metrics)[number]["key"]>("estimatedMax")
  const select = useRef<HTMLSelectElement>(null)
  const history = histories.find(({ key }) => key === selectedKey) ?? histories[0]
  const entries = history?.entries ?? []
  const active = metrics.find(({ key }) => key === metric)!
  const points = entries.map((entry) => ({ date: shortDate(entry.date), value: entry[metric] }))
  const plotted = points.filter(({ value }) => value !== null)
  const first = plotted[0]
  const last = plotted[plotted.length - 1]
  const change = plotted.length > 1 ? last.value! - first.value! : null

  return <>
    <section className={`${card} space-y-4`} aria-labelledby="exercise-progress">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><p className="text-sm font-bold text-forge-positive">Progressão de carga</p><h2 id="exercise-progress" className="text-lg font-extrabold">Evolução por exercício</h2></div>
        {change !== null && <span className="rounded-full bg-forge-surface px-2 py-1 text-xs font-bold text-zinc-300">{signed(change)} {active.unit} no período</span>}
      </div>
      {history ? <>
        <select ref={select} aria-label="Exercício para análise" value={history.key} onChange={(event) => setSelectedKey(event.target.value)}
          className={`${inset} min-h-11 w-full border border-forge-border px-3 text-sm font-bold`}>
          {histories.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
        </select>
        <Segments label="Métrica do exercício" options={metrics.map(({ key, label }) => ({ value: key, label }))} value={metric} onChange={setMetric} />
        <dl className="grid grid-cols-2 gap-2 text-center">
          {metrics.map(({ key, name, unit }) => {
            const best = Math.max(0, ...entries.map((entry) => entry[key] ?? 0))
            const previous = key === "maxWeight" || key === "maxReps" ? history.previousBest?.[key] : undefined
            return <div key={key} className={`${inset} p-2`}><dt className="text-sm text-forge-muted">{name}</dt>
              <dd className="font-extrabold text-white">{key === "estimatedMax" && !best ? "—" : `${fmt(best)} ${unit}`}</dd>
              {previous !== undefined && <dd className="text-sm text-forge-muted">Anterior: {fmt(previous)} {unit}</dd>}
            </div>
          })}
        </dl>
        <div className={`${inset} space-y-2 p-3`}>
          <div className="flex flex-wrap justify-between gap-x-2 text-sm"><h3 className="font-bold">{active.name} ({active.unit})</h3><span className="text-forge-muted">{plotted.length} {plotted.length === 1 ? "registro" : "registros"}</span></div>
          {plotted.length ? <div className="h-40 min-w-0" role="img" aria-label={`${active.name} por sessão. Os valores aparecem no histórico abaixo.`}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={points} margin={{ right: 12, top: 8, bottom: 4 }}>
                <CartesianGrid vertical={false} stroke="#27272d" strokeDasharray="3 4" />
                <XAxis dataKey="date" tick={tick} minTickGap={18} interval="preserveStartEnd" />
                <YAxis tick={tick} width={46} domain={["auto", "auto"]} tickFormatter={fmt} allowDecimals={metric !== "maxReps"} />
                <Tooltip contentStyle={tooltip} itemStyle={{ color: "#22c55e" }} formatter={(value) => [`${fmt(Number(value))} ${active.unit}`, active.name]} />
                <Line dataKey="value" stroke="#22c55e" strokeWidth={2.5} dot={plotted.length < 18} connectNulls isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div> : <p className="text-sm text-forge-muted">Sem estimativa disponível para as séries do período.</p>}
          {metric === "estimatedMax" && <p className="text-sm text-forge-muted">Estimativa de Epley para séries com carga e até 10 repetições.</p>}
        </div>
        {change !== null && <div className={`${inset} flex flex-wrap items-center justify-between gap-2 p-3 text-sm`}>
          <div><p className="text-forge-muted">Primeiro · {first.date}</p><strong>{fmt(first.value!)} {active.unit}</strong></div>
          <ArrowRight size={16} className="text-forge-positive" aria-hidden="true" />
          <div className="text-right"><p className="text-forge-muted">Último · {last.date}</p><strong>{fmt(last.value!)} {active.unit}</strong></div>
        </div>}
        <div className="space-y-2">
          <h3 className="text-sm font-bold">Histórico de sessões</h3>
          {[...entries].reverse().map((entry, index) => <article key={`${entry.sessionId}-${index}`} className={`${inset} p-3 text-sm`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2"><time dateTime={entry.date.toISOString()} className="font-bold">{entry.date.toLocaleDateString("pt-BR")}</time>
                {!!entry.records.length && <span className="rounded-full bg-forge-positive/10 px-2 py-0.5 text-xs font-bold text-forge-positive" title={`Recordes: ${entry.records.join(", ")}`}>PR</span>}
              </div>
              <span className="font-semibold text-zinc-300">{entry[metric] === null ? "—" : `${fmt(entry[metric])} ${active.unit}`}</span>
            </div>
            <p className="mt-1 break-words text-forge-muted">{entry.sessionName}{metric !== "volume" && ` · ${fmt(entry.volume)} kg de volume`}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">{entry.sets.map((set, index) => <span key={index} className="rounded-full bg-forge-pill px-2 py-1">{fmt(set.weight)} kg × {set.reps}</span>)}</div>
          </article>)}
        </div>
      </> : <Empty>Nenhum exercício com séries válidas neste período.</Empty>}
    </section>
    <details className={card}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg font-bold marker:hidden">Recordes pessoais <ChevronRight size={16} aria-hidden="true" /></summary>
      {histories.some(({ entries }) => entries.some(({ records }) => records.length)) ? <div className="space-y-2 pt-2">
        {histories.filter(({ entries }) => entries.some(({ records }) => records.length)).map(({ key, name, entries }) =>
          <button key={key} type="button" onClick={() => { setSelectedKey(key); select.current?.focus() }} className={`${inset} min-h-11 w-full p-3 text-left text-sm`}>
            <strong className="break-words">{name}</strong>
            <span className="block text-forge-muted">{entries.filter(({ records }) => records.length).map((entry) =>
              `${shortDate(entry.date)}: ${entry.records.map((record) => record === "Carga" ? `${fmt(entry.maxWeight)} kg` : `${entry.maxReps} reps`).join(" e ")}`,
            ).join(" · ")}</span>
          </button>)}
      </div> : <Empty>Nenhuma marca anterior superada neste período.</Empty>}
    </details>
  </>
}

function WeeklyChart({ weeks, metric }: { weeks: Summary["weeks"]; metric: "volume" | "workouts" }) {
  const isVolume = metric === "volume"
  const title = isVolume ? "Volume semanal (kg)" : "Frequência semanal"
  return <section className={`${card} space-y-2`}>
    <h2 className="font-extrabold">{title}</h2>
    <p className="text-sm text-forge-muted">{isVolume ? "Soma de carga × repetições das séries válidas." : "Treinos concluídos em cada semana."}</p>
    {weeks.some((week) => week[metric] > 0) ? <>
      <div className="h-44 min-w-0" role="img" aria-label={title}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={weeks} margin={{ right: 8, top: 6 }}>
            <CartesianGrid stroke="#27272d" vertical={false} />
            <XAxis dataKey="label" tick={tick} minTickGap={20} interval="preserveStartEnd" />
            <YAxis tick={tick} width={44} allowDecimals={false} tickFormatter={(value) => value >= 1000 ? `${fmt(value / 1000)}k` : fmt(value)} />
            <Tooltip contentStyle={tooltip} itemStyle={{ color: "#22c55e" }} formatter={(value) => [`${fmt(Number(value))}${isVolume ? " kg" : ""}`, isVolume ? "Volume" : "Treinos"]} />
            <Bar dataKey={metric} fill="#22c55e" radius={[5, 5, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm text-forge-muted">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold">Ver valores por semana</summary>
        <dl className="divide-y divide-forge-border">{weeks.map((week) => <div key={week.key} className="flex justify-between gap-2 py-1.5">
          <dt>{week.label}</dt><dd>{fmt(week[metric])}{isVolume ? " kg" : ""}</dd>
        </div>)}</dl>
      </details>
    </> : <Empty>{isVolume ? "Sem volume registrado neste período." : "Nenhum treino concluído neste período."}</Empty>}
  </section>
}

export function EvolutionSummary({ sessions, weighIns }: { sessions: Session[]; weighIns: WeighIn[] | null }) {
  const [period, setPeriod] = useState<SummaryPeriod>(12)
  const now = new Date()
  const data = buildEvolutionSummary(sessions, period, now)
  const { current, previous, histories } = data
  const weighIn = weighIns?.find(({ recorded_on }) => recorded_on >= localDate(data.start) && recorded_on <= localDate(now))
  const average = current.workouts ? current.sets / current.workouts : 0
  const distribution = histories.map(({ key, name, entries }) => ({
    key, name, count: entries.reduce((sum, entry) => sum + entry.sets.length, 0),
  })).sort((a, b) => b.count - a.count)
  return <div className="space-y-4">
    <Trend data={data} />
    <section aria-labelledby="evolution-period" className="grid grid-cols-1 items-center gap-2 min-[380px]:grid-cols-[1fr_1.6fr]">
      <h2 id="evolution-period" className="text-sm font-bold text-forge-muted">Período de análise</h2>
      <Segments label="Período de análise" value={period} onChange={setPeriod} options={periods.map((week) => ({ value: week, label: `${week} sem.` }))} />
    </section>
    <dl className="grid grid-cols-2 gap-2" aria-label="Indicadores do período">
      {[
        ["Treinos concluídos", fmt(current.workouts), previous.workouts ? `${signed(current.workouts - previous.workouts)} vs. anterior` : `${fmt(current.workouts / period)} por semana`, false],
        ["Volume total", `${fmt(current.volume)} kg`, previous.sets ? `${signed(current.volume - previous.volume)} kg vs. anterior` : "Sem base anterior", true],
        ["Séries válidas", fmt(current.sets), `${fmt(average)} por treino`, false],
        ["Última pesagem", weighIn ? `${fmt(Number(weighIn.weight_kg))} kg` : "—", weighIn ? weighIn.recorded_on.split("-").reverse().join("/") : weighIns ? "Sem pesagem no período" : "Pesagens indisponíveis", true],
      ].map(([label, value, detail, accent]) => <div key={String(label)} className={card}>
        <dt className="text-sm font-semibold text-forge-muted">{label}</dt>
        <dd className={`mt-1 wrap-anywhere text-xl font-black tracking-tight ${accent ? "text-forge-positive" : "text-white"}`}>{value}</dd>
        <dd className="mt-1 text-sm text-forge-muted">{detail}</dd>
      </div>)}
    </dl>
    <ExerciseProgress histories={histories} />
    <section className={`${card} space-y-3`}>
      <div><h2 className="font-extrabold">Séries por exercício</h2><p className="text-sm text-forge-muted">{histories.length ? `${histories.length} ${histories.length === 1 ? "exercício com séries válidas" : "exercícios com séries válidas"} no período.` : "Distribuição das séries válidas do período."}</p></div>
      {distribution.length ? <ul className="space-y-3">{distribution.map(({ key, name, count }) => <li key={key} className="space-y-1">
        <div className="flex items-start justify-between gap-2 text-sm"><span className="min-w-0 break-words font-semibold">{name}</span><span className="shrink-0 text-forge-muted">{count} {count === 1 ? "série" : "séries"}</span></div>
        <progress aria-label={`${name}: ${count} de ${current.sets} séries`} value={count} max={current.sets} className="block h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-forge-positive [&::-webkit-progress-bar]:bg-forge-pill [&::-webkit-progress-value]:bg-forge-positive" />
      </li>)}</ul> : <Empty>Sem séries válidas para distribuir.</Empty>}
    </section>
    <WeeklyChart weeks={data.weeks} metric="volume" />
    <WeeklyChart weeks={data.weeks} metric="workouts" />
  </div>
}
