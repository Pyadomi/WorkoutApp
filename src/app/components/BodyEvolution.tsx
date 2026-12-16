import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { toast } from "sonner"
import { decimal, displayDate, exerciseTargets, goalProgress, loadEvolution, localDate, periods, periodStart, resolveExerciseGoalKey, type Goal, type WeighIn } from "../bodyEvolution"
import { supabase } from "../supabaseClient"
import type { Cycle, Session } from "../types"
import { panel as card, whiteButton } from "./ForgeShell"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog"
import { BodyMetrics } from "./BodyMetrics"

const panel = `${card} min-w-0 p-4`
const control = "min-h-11 min-w-0 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-base text-zinc-100 focus-visible:outline-2 focus-visible:outline-[#58c98b]"
const primary = whiteButton
const secondary = "min-h-11 rounded-full border border-forge-border bg-forge-surface px-3 text-sm font-bold text-white disabled:opacity-50"
const kg = (value: number | null | undefined) => value == null ? "—" : `${decimal.format(value)} kg`
const weighOrder = (a: WeighIn, b: WeighIn) => b.recorded_on.localeCompare(a.recorded_on) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)
const weighColumns = ["recorded_on", "created_at", "id"]
const goalColumns = ["created_at", "id"]

function useRows<T extends { id: string }>(table: string, userId: string, order: string[]) {
  const [rows, setRows] = useState<T[]>([])
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [error, setError] = useState("")
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  useEffect(() => {
    let active = true
    setStatus("loading")
    loadEvolution<T>(table, userId, order).then(
      (data) => { if (active) { setRows(data); setStatus("ready") } },
      () => { if (active) setStatus("error") },
    )
    return () => { active = false }
  }, [table, userId, order, retry])
  const mutate = async (values: object, message: string, id?: string, remove = false) => {
    if (pending.current) return false
    pending.current = true
    setBusy(true)
    setError("")
    try {
      const source = supabase.from(table)
      const query = id
        ? (remove ? source.delete() : source.update(values)).eq("id", id).eq("user_id", userId)
        : source.insert({ ...values, user_id: userId })
      const { data, error } = await query.select().single()
      if (error || !data) throw error || new Error("Registro indisponível")
      setRows((previous) => remove ? previous.filter((item) => item.id !== id) :
        id ? previous.map((item) => item.id === id ? data as T : item) : [data as T, ...previous])
      toast.success(message)
      return true
    } catch {
      setError("Não foi possível confirmar a operação. Confira a conexão e tente novamente.")
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { rows, status, error, busy, mutate, clearError: () => setError(""), retry: () => setRetry((n) => n + 1) }
}

function State({ status, label, retry }: { status: string; label: string; retry: () => void }) {
  if (status === "ready") return null
  return <div className={panel}>{status === "loading"
    ? <p role="status" className="text-sm text-zinc-400">Carregando {label}…</p>
    : <><p role="alert" className="mb-3 text-sm text-red-300">Não foi possível carregar {label}.</p><button className={secondary} onClick={retry}>Tentar novamente</button></>}</div>
}

export function BodyEvolution({ userId, openRequest }: { userId: string; openRequest?: number }) {
  const store = useRows<WeighIn>("body_weigh_ins", userId, weighColumns)
  const [period, setPeriod] = useState("30d")
  const [draft, setDraft] = useState<{ id?: string; date: string; weight: string } | null>(null)
  const [validation, setValidation] = useState("")
  const [metrics, setMetrics] = useState(false)
  const handled = useRef<number | undefined>(undefined)
  const opening = draft ? draft.id ?? "new" : null
  const weightInput = useRef<HTMLInputElement>(null)
  useEffect(() => { if (opening) weightInput.current?.focus() }, [opening])
  const rows = useMemo(() => [...store.rows].sort(weighOrder), [store.rows])
  const start = periodStart(period)
  const filtered = rows.filter((row) => row.recorded_on >= start)
  const latest = rows[0]?.weight_kg
  const initial = filtered[filtered.length - 1]?.weight_kg
  const change = initial == null ? null : Number(filtered[0].weight_kg) - Number(initial)
  const points = [...filtered].reverse().map((row) => ({ date: displayDate(row.recorded_on), kg: Number(row.weight_kg) }))

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    const weight = Number(draft.weight)
    if (!draft.date || draft.date > localDate() || !Number.isFinite(weight) || weight < 20 || weight > 400) {
      setValidation("Informe uma data até hoje e um peso entre 20 e 400 kg.")
      return
    }
    setValidation("")
    if (await store.mutate({ recorded_on: draft.date, weight_kg: weight }, draft.id ? "Pesagem atualizada" : "Pesagem registrada", draft.id)) setDraft(null)
  }
  const open = (row?: WeighIn) => {
    setValidation("")
    store.clearError()
    setDraft(row ? { id: row.id, date: row.recorded_on, weight: String(row.weight_kg) } : { date: localDate(), weight: "" })
  }
  useEffect(() => {
    if (openRequest && openRequest !== handled.current && store.status === "ready") {
      handled.current = openRequest
      open()
    }
  }, [openRequest, store.status])
  return (
    <div className="space-y-4">
      <State status={store.status} label="as pesagens" retry={store.retry} />
      {!draft && store.error && <p role="alert" className="text-sm text-red-300">{store.error}</p>}
      {draft && <Dialog open onOpenChange={(isOpen) => { if (!isOpen && !store.busy) setDraft(null) }}><DialogContent>
        <DialogTitle>{draft.id ? "Editar pesagem" : "Registrar peso corporal"}</DialogTitle>
        <DialogDescription>Este registro fica visível apenas para você.</DialogDescription>
        {(validation || store.error) && <p role="alert" className="text-sm text-red-300">{validation || store.error}</p>}
        <form onSubmit={save}>
        <fieldset disabled={store.busy} className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm text-zinc-300">Data<input type="date" required max={localDate()} value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} className={control} /></label>
          <label className="grid gap-1 text-sm text-zinc-300">Peso (kg)<input ref={weightInput} type="number" inputMode="decimal" required min="20" max="400" step="0.01" value={draft.weight} onChange={(event) => setDraft({ ...draft, weight: event.target.value })} className={control} /></label>
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={primary}>{store.busy ? "Salvando…" : "Salvar pesagem"}</button><button type="button" className={secondary} onClick={() => { setDraft(null); setValidation(""); store.clearError() }}>Cancelar</button></div>
        </fieldset>
        </form>
      </DialogContent></Dialog>}
      {store.status === "ready" && <>
        <section className={panel} aria-labelledby="weight-chart">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 id="weight-chart" className="text-base font-extrabold">Evolução corporal</h2><p className="text-sm text-forge-muted">Pesagens privadas</p></div>
            <button type="button" className={primary} onClick={() => open()} disabled={store.busy}>Registrar</button>
          </div>
          <dl className="my-4 grid grid-cols-3 gap-2 text-center">
            {[
              ["Atual", kg(latest)], ["Inicial", kg(initial)], ["Variação", change === null ? "—" : `${change > 0 ? "+" : ""}${kg(change)}`],
            ].map(([label, value]) => <div key={label} className="min-w-0 rounded-2xl bg-forge-surface px-1 py-3"><dt className="text-sm text-forge-muted">{label}</dt><dd className={`mt-1 wrap-anywhere text-sm font-black ${label === "Variação" && change !== null ? "text-forge-positive" : "text-white"}`}>{value}</dd></div>)}
          </dl>
          {points.length ? <div className="h-56 min-w-0 sm:h-72" role="img" aria-label="Gráfico de peso. Valores disponíveis no histórico abaixo.">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={points} margin={{ left: 0, right: 14, bottom: 6 }}>
                <CartesianGrid vertical={false} stroke="#27272a" />
                <XAxis dataKey="date" tick={{ fill: "#a1a1aa", fontSize: 12 }} minTickGap={24} />
                <YAxis domain={["auto", "auto"]} width={48} tick={{ fill: "#a1a1aa", fontSize: 12 }} tickFormatter={(value) => decimal.format(value)} />
                <Tooltip formatter={(value) => [kg(Number(value)), "Peso"]} contentStyle={{ background: "#18181b", borderColor: "#3f3f46", color: "#fff" }} itemStyle={{ color: "#58c98b" }} />
                <Line type="linear" dataKey="kg" stroke="#22c55e" strokeWidth={2} dot={points.length < 24} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div> : <p className="text-sm text-zinc-400">{rows.length ? "Nenhuma pesagem neste período. Selecione outro intervalo." : "Nenhuma pesagem registrada."}</p>}
          {!!rows.length && <label className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-forge-muted">Período<select className={control} value={period} onChange={(event) => setPeriod(event.target.value)}>{periods.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
        </section>
        <section className={`${panel} flex flex-wrap items-center justify-between gap-2`}>
          <h2 className="text-sm font-extrabold">Medidas corporais</h2>
          <button className="min-h-11 text-sm font-bold text-rose-400" onClick={() => setMetrics(true)}>Atualizar</button>
        </section>
        <Dialog open={metrics} onOpenChange={setMetrics}><DialogContent>
          <DialogTitle>Medidas corporais</DialogTitle><DialogDescription>Registre altura e peso para acompanhar seu IMC.</DialogDescription>
          <BodyMetrics userId={userId} onSaved={() => { setMetrics(false); store.retry() }} />
        </DialogContent></Dialog>
        {!!rows.length && <section className={panel}>
          <h2 className="mb-2 text-base font-bold text-white">Histórico de pesagens</h2>
          <ul className="divide-y divide-zinc-800">{rows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-sm text-zinc-300">{displayDate(row.recorded_on)} <strong className="ml-1 text-white">{kg(row.weight_kg)}</strong></span>
            <div className="flex flex-wrap gap-2"><button className={secondary} disabled={store.busy} onClick={() => open(row)} aria-label={`Editar pesagem de ${displayDate(row.recorded_on)}, ${kg(row.weight_kg)}`}>Editar</button>
              <button className={`${secondary} !text-red-300`} disabled={store.busy} aria-label={`Excluir pesagem de ${displayDate(row.recorded_on)}, ${kg(row.weight_kg)}`} onClick={async () => {
                if (window.confirm(`Excluir a pesagem de ${displayDate(row.recorded_on)} (${kg(row.weight_kg)})?`)) {
                  if (await store.mutate({}, "Pesagem excluída", row.id, true) && draft?.id === row.id) setDraft(null)
                }
              }}>Excluir</button></div>
          </li>)}</ul>
        </section>}
      </>}
    </div>
  )
}

type GoalDraft = { goal?: Goal; kind: Goal["kind"]; exercise: string; target: string }
const goalExerciseKey = (goal?: Goal) =>
  resolveExerciseGoalKey(goal?.exercise_key ?? null, goal?.exercise_label)

export function PersonalGoals({ userId, cycles, sessions, trainingReady }: { userId: string; cycles: Cycle[]; sessions: Session[]; trainingReady: boolean }) {
  const store = useRows<Goal>("personal_goals", userId, goalColumns)
  const weights = useRows<WeighIn>("body_weigh_ins", userId, weighColumns)
  const latest = weights.status === "ready" ? weights.rows[0]?.weight_kg ?? null : null
  const exercises = useMemo(() => exerciseTargets(cycles, sessions), [cycles, sessions])
  const [draft, setDraft] = useState<GoalDraft | null>(null)
  const [validation, setValidation] = useState("")
  const opening = draft ? draft.goal?.id ?? "new" : null
  const targetInput = useRef<HTMLInputElement>(null)
  const draftGoalKey = goalExerciseKey(draft?.goal)
  useEffect(() => { if (opening) targetInput.current?.focus() }, [opening])
  const baseline = draft?.goal ? draft.goal.initial_kg : latest
  const open = (goal?: Goal) => {
    store.clearError()
    setValidation("")
    setDraft({ goal, kind: goal?.kind ?? (latest === null && exercises.length ? "load" : "weight"), exercise: goalExerciseKey(goal) ?? "", target: goal ? String(goal.target_kg) : "" })
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    const target = Number(draft.target)
    const exercise = exercises.find((item) => item.key === draft.exercise)
    const retained = draftGoalKey !== null && draftGoalKey === draft.exercise
    if (!Number.isFinite(target) || target <= 0 || target > 999999.99) return setValidation("Informe uma carga ou peso válido em kg.")
    if (draft.kind === "weight" && (baseline === null || target < 20 || target > 400 || target === Number(baseline))) {
      return setValidation(baseline === null ? "Registre uma pesagem antes de criar a meta." : "Informe um peso entre 20 e 400 kg, diferente do peso inicial.")
    }
    if (draft.kind === "load" && !exercise && !retained) return setValidation("Selecione um exercício.")
    setValidation("")
    const fields = { target_kg: target, exercise_key: draft.kind === "load" ? exercise?.key ?? draft.goal?.exercise_key : null, exercise_label: draft.kind === "load" ? exercise?.label.slice(0, 300) ?? draft.goal?.exercise_label : null }
    if (await store.mutate(draft.goal ? fields : { ...fields, kind: draft.kind, initial_kg: draft.kind === "weight" ? baseline : null },
      draft.goal ? "Meta atualizada" : "Meta criada", draft.goal?.id)) setDraft(null)
  }

  return <div className="space-y-4">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <h2 className="text-base font-extrabold text-white">Metas pessoais</h2>
      <button className={primary} disabled={store.status !== "ready" || store.busy || !!draft} onClick={() => open()}>+ Criar meta</button>
    </header>
    <State status={store.status} label="as metas" retry={store.retry} />
    <State status={weights.status} label="as pesagens das metas" retry={weights.retry} />
    {!trainingReady && <p role="status" className="text-sm text-zinc-400">Os dados de treino ainda não estão disponíveis para calcular as cargas.</p>}
    {!draft && store.error && <p role="alert" className="text-sm text-red-300">{store.error}</p>}
    {draft && <Dialog open onOpenChange={(isOpen) => { if (!isOpen && !store.busy) setDraft(null) }}><DialogContent>
      <DialogTitle>{draft.goal ? "Editar meta" : "Nova meta"}</DialogTitle>
      <DialogDescription>Defina um objetivo de peso ou de carga.</DialogDescription>
      {(validation || store.error) && <p role="alert" className="text-sm text-red-300">{validation || store.error}</p>}
      <form onSubmit={save}>
      <fieldset disabled={store.busy} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm text-zinc-300">Tipo de meta<select className={control} value={draft.kind} disabled={!!draft.goal} onChange={(event) => setDraft({ ...draft, kind: event.target.value as Goal["kind"], target: "" })}><option value="weight">Peso corporal</option><option value="load">Carga por exercício</option></select></label>
        <label className="grid gap-1 text-sm text-zinc-300">{draft.kind === "weight" ? "Peso desejado (kg)" : "Carga-alvo (kg)"}<input ref={targetInput} className={control} type="number" inputMode="decimal" required step="0.01" min={draft.kind === "weight" ? "20" : "0.01"} max={draft.kind === "weight" ? "400" : "999999.99"} value={draft.target} onChange={(event) => setDraft({ ...draft, target: event.target.value })} /></label>
        {draft.kind === "load" ? <label className="grid min-w-0 gap-1 text-sm text-zinc-300 sm:col-span-2">Exercício<select className={`${control} w-full`} required value={draft.exercise} onChange={(event) => setDraft({ ...draft, exercise: event.target.value })}>
          <option value="">{exercises.length ? "Selecione um exercício" : "Nenhum exercício disponível"}</option>
          {draftGoalKey && !exercises.some((entry) => entry.key === draftGoalKey) && <option value={draftGoalKey}>{draft.goal?.exercise_label}</option>}
          {exercises.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
        </select></label> : <p className="text-sm text-zinc-400 sm:col-span-2">{baseline == null ? "Registre uma pesagem antes de criar a meta." : `Peso inicial: ${kg(baseline)}.`}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={primary}>{store.busy ? "Salvando…" : "Salvar meta"}</button><button type="button" className={secondary} onClick={() => { setDraft(null); setValidation(""); store.clearError() }}>Cancelar</button></div>
      </fieldset>
      </form></DialogContent></Dialog>}
    {store.status === "ready" && [false, true].map((done) => {
      const list = store.rows.filter((goal) => Boolean(goal.completed_at) === done)
      if (done && !list.length) return null
      return <section key={String(done)} className="space-y-3">
        {done && <h2 className="text-sm font-bold text-forge-muted">Metas concluídas</h2>}
        {!list.length && <p className={`${panel} text-sm text-zinc-400`}>{done ? "As metas que você concluir aparecerão aqui." : "Nenhuma meta em andamento. Crie uma meta de peso ou de carga para começar."}</p>}
        {list.map((goal) => {
          const exercise = goal.kind === "load" ? exercises.find((item) => item.key === goalExerciseKey(goal)) : undefined
          const current = goal.kind === "weight" ? latest : exercise?.best ?? null
          const { percent, reached } = goalProgress(goal, current)
          const title = goal.kind === "weight" ? (Number(goal.target_kg) > Number(goal.initial_kg) ? "Ganhar peso" : "Perder peso") : exercise?.label ?? goal.exercise_label
          return <article key={goal.id} className={panel}>
            <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="min-w-0 break-words font-bold text-white">{title}</h3><span className="text-sm font-bold text-[#58c98b]">{reached ? "Alvo alcançado" : current === null ? "Sem registro" : `${percent}%`}</span></div>
            <p className="mt-1 text-sm text-zinc-400">{goal.kind === "weight" ? `Inicial: ${kg(goal.initial_kg)} · Atual: ${kg(current)}` : `Melhor carga: ${kg(current)}`} · Alvo: {kg(goal.target_kg)}</p>
            <progress aria-label={`Progresso: ${title}`} value={percent} max="100" className="mt-3 h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-zinc-800 [&::-webkit-progress-value]:bg-[#22a05e] [&::-moz-progress-bar]:bg-[#22a05e]" />
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={secondary} disabled={store.busy} onClick={() => store.mutate({ completed_at: done ? null : new Date().toISOString() }, done ? "Meta reaberta" : "Meta concluída", goal.id)}>{done ? "Reabrir" : "Concluir"}</button>
              <button className={secondary} disabled={store.busy} onClick={() => open(goal)}>Editar</button>
              <button className={`${secondary} !text-red-300`} disabled={store.busy} onClick={async () => {
                if (window.confirm(`Excluir a meta “${title}”?`)) {
                  if (await store.mutate({}, "Meta excluída", goal.id, true) && draft?.goal?.id === goal.id) setDraft(null)
                }
              }}>Excluir</button>
            </div>
          </article>
        })}
      </section>
    })}
  </div>
}
