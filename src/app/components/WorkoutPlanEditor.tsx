import { useEffect, useRef, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import * as Tabs from "@radix-ui/react-tabs"
import { motion, Reorder, useDragControls, useReducedMotion } from "motion/react"
import {
  ArrowDown, ArrowLeft, ArrowUp, CalendarDays, ChevronRight, CircleHelp,
  Dumbbell, GripVertical, Layers3, ListOrdered, Pencil, Plus, Save, Settings2, Trash2,
} from "lucide-react"
import type { Cycle, Exercise, WorkoutDay } from "../types"
import {
  DayNameForm, ExerciseForm, focus, FormError, iconButton,
  PlanSettings, PlanSheet, primary, secondary, validExercise,
} from "./WorkoutPlanPanels"

const newDay = (name: string): WorkoutDay => ({ id: crypto.randomUUID(), name, exercises: [] })
const newExercise = (): Exercise => ({ id: crypto.randomUUID(), name: "", sets: 3, repsTarget: "8-12" })
const number = (index: number) => String(index + 1).padStart(2, "0")
const count = (value: number, singular: string, plural: string) => `${value} ${value === 1 ? singular : plural}`

function move<T>(items: T[], index: number, direction: -1 | 1) {
  if (index < 0 || index + direction < 0 || index + direction >= items.length) return items
  const next = [...items]
  const [item] = next.splice(index, 1)
  next.splice(index + direction, 0, item)
  return next
}

type Panel =
  | { kind: "settings" | "manage" | "addDay" | "discard" }
  | { kind: "renameDay" | "deleteDay"; dayId: string }
  | { kind: "exercise"; dayId: string; exercise: Exercise; editing: boolean }
  | { kind: "orderExercise"; dayId: string; exerciseId: string }

function OrderButtons({ index, length, name, onMove }: {
  index: number; length: number; name: string; onMove: (direction: -1 | 1) => void
}) {
  return <div className="flex shrink-0">
    <button type="button" className={iconButton} disabled={index === 0} aria-label={`Mover ${name} para cima`} onClick={() => onMove(-1)}><ArrowUp size={17} /></button>
    <button type="button" className={iconButton} disabled={index === length - 1} aria-label={`Mover ${name} para baixo`} onClick={() => onMove(1)}><ArrowDown size={17} /></button>
  </div>
}

function ExerciseRow({ exercise, index, sortable, onEdit, onOrder }: {
  exercise: Exercise; index: number; sortable: boolean; onEdit: () => void; onOrder: () => void
}) {
  const drag = useDragControls()
  const reduced = useReducedMotion()
  const pointerStart = useRef<number | null>(null)
  const dragged = useRef(false)
  return (
    <Reorder.Item
      value={exercise.id}
      dragListener={false}
      dragControls={drag}
      dragMomentum={false}
      onDragStart={() => { dragged.current = true }}
      transition={reduced ? { duration: 0 } : undefined}
      whileDrag={{ backgroundColor: "#25312a" }}
      className="relative flex min-w-0 items-center gap-1 rounded-xl bg-[#171719] px-1 sm:px-2"
    >
      <button
        type="button"
        aria-label={`Reordenar ${exercise.name}`}
        disabled={!sortable}
        className={`${iconButton} touch-none enabled:cursor-grab enabled:active:cursor-grabbing`}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          pointerStart.current = event.clientY
          dragged.current = false
          drag.start(event)
        }}
        onPointerMove={(event) => {
          if (pointerStart.current !== null && Math.abs(event.clientY - pointerStart.current) > 4) dragged.current = true
        }}
        onPointerUp={() => { pointerStart.current = null }}
        onPointerCancel={() => { pointerStart.current = null }}
        onClick={(event) => {
          if (event.detail === 0 || !dragged.current) onOrder()
          dragged.current = false
        }}
      ><GripVertical size={18} /></button>
      <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#70d59c]">{number(index)}</span>
      <button type="button" aria-label={`Editar ${exercise.name}`} onClick={onEdit} className={`flex min-h-16 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-2.5 text-left hover:bg-white/5 sm:px-3 ${focus}`}>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-bold text-white sm:text-base">{exercise.name || "Exercício sem nome"}</span>
          <span className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 break-words text-sm text-zinc-400">
            <span>{count(exercise.sets, "série", "séries")} × {exercise.repsTarget} reps</span>
            <span>{exercise.restSeconds != null ? `${exercise.restSeconds}s de descanso` : "Sem descanso definido"}</span>
          </span>
        </span>
        <ChevronRight size={17} className="shrink-0 text-zinc-400" aria-hidden="true" />
      </button>
    </Reorder.Item>
  )
}

export function WorkoutPlanEditor({ plan, saving, onSave, onExit, restoreFocus }: {
  plan?: Cycle
  saving: boolean
  onSave: (plan: Cycle) => Promise<boolean>
  onExit: () => void
  restoreFocus: () => void
}) {
  const [draft, setDraft] = useState<Cycle>(() => {
    if (plan) return structuredClone(plan)
    return { id: crypto.randomUUID(), user_id: "", name: "", description: "", weeks: 8, days: [newDay("Treino A")], is_active: false }
  })
  const initial = useRef(draft)
  const [dayId, setDayId] = useState(draft.days[0]?.id ?? "")
  const [panel, setPanel] = useState<Panel | null>(null)
  const [error, setError] = useState("")
  const [status, setStatus] = useState("")
  const heading = useRef<HTMLHeadingElement>(null)
  const addExercise = useRef<HTMLButtonElement>(null)
  const addDivision = useRef<HTMLButtonElement>(null)
  const tabs = useRef<HTMLDivElement>(null)
  const panelOpener = useRef<HTMLElement | null>(null)
  const pending = useRef(false)
  const day = draft.days.find((item) => item.id === dayId)
  const dayIndex = draft.days.findIndex((item) => item.id === dayId)
  const allExercises = draft.days.reduce((sum, item) => sum + item.exercises.length, 0)
  const editing = Boolean(plan)
  const busy = saving || pending.current

  useEffect(() => {
    const list = tabs.current
    const active = list?.querySelector('[aria-selected="true"]')
    if (!list || !active) return
    const area = list.getBoundingClientRect()
    const selected = active.getBoundingClientRect()
    if (selected.right > area.right) list.scrollLeft += selected.right - area.right + 4
    else if (selected.left < area.left) list.scrollLeft -= area.left - selected.left + 4
  }, [dayId, dayIndex])

  function open(next: Panel) {
    panelOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPanel(next)
  }

  function update(transform: (current: Cycle) => Cycle) {
    setDraft(transform)
    setError("")
  }

  function updateDay(id: string, transform: (current: WorkoutDay) => WorkoutDay) {
    update((current) => ({ ...current, days: current.days.map((item) => item.id === id ? transform(item) : item) }))
  }

  function closeEditor() {
    if (busy) return
    if (draft === initial.current) onExit()
    else open({ kind: "discard" })
  }

  async function save() {
    if (pending.current || saving) return
    if (!draft.name.trim()) return open({ kind: "settings" })
    if (!Number.isInteger(draft.weeks) || draft.weeks < 1 || draft.weeks > 52) {
      setError("A duração deve ser de 1 a 52 semanas.")
      return open({ kind: "settings" })
    }
    if (!draft.days.length) {
      setError("Adicione pelo menos uma divisão antes de salvar.")
      addDivision.current?.focus()
      return
    }
    const invalidDay = draft.days.find((item) => !item.name.trim() || !item.exercises.length || item.exercises.some((exercise) => !validExercise(exercise)))
    if (invalidDay) {
      setDayId(invalidDay.id)
      setError(!invalidDay.name.trim() ? "Todas as divisões precisam de um nome."
        : !invalidDay.exercises.length ? `Adicione pelo menos um exercício em ${invalidDay.name}.`
          : `Confira o nome, as séries e as repetições dos exercícios em ${invalidDay.name}.`)
      return
    }
    pending.current = true
    setError("")
    try {
      if (await onSave(draft)) onExit()
      else setError("Não foi possível salvar a ficha. Suas alterações continuam aqui.")
    } catch {
      setError("Não foi possível salvar a ficha. Suas alterações continuam aqui.")
    } finally {
      pending.current = false
    }
  }

  function renderPanel(current: Panel) {
    const target = "dayId" in current ? draft.days.find((item) => item.id === current.dayId) : undefined
    switch (current.kind) {
      case "settings":
        return ["Configurações da ficha", "Defina o nome e a duração do seu ciclo.", <PlanSettings plan={draft} onApply={(changes) => {
          update((value) => ({ ...value, ...changes }))
          setPanel(null)
        }} />] as const
      case "addDay":
      case "renameDay":
        return [target ? "Renomear divisão" : "Nova divisão", "Escolha um nome para identificar este treino.", <DayNameForm name={target?.name ?? ""} editing={Boolean(target)} onApply={(name) => {
          if (target) updateDay(target.id, (item) => ({ ...item, name }))
          else {
            const created = newDay(name)
            update((value) => ({ ...value, days: [...value.days, created] }))
            setDayId(created.id)
          }
          setPanel(null)
        }} />] as const
      case "manage":
        return ["Gerenciar divisões", "Use as setas para mudar a ordem das abas.", <div className="space-y-3">
          <ol className="space-y-2">
            {draft.days.map((item, index) => <li key={item.id} className="rounded-xl bg-zinc-900 p-2">
              <div className="flex items-center gap-2 px-2 py-1 text-sm">
                <span className="font-mono text-[#70d59c]">{number(index)}</span>
                <span className="min-w-0 break-words font-bold">{item.name || "Divisão sem nome"}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between">
                <OrderButtons index={index} length={draft.days.length} name={item.name} onMove={(direction) => {
                  update((value) => ({ ...value, days: move(value.days, index, direction) }))
                  setStatus(`${item.name}: posição ${index + direction + 1}.`)
                }} />
                <div className="flex">
                  <button className={iconButton} type="button" aria-label={`Renomear ${item.name}`} onClick={() => setPanel({ kind: "renameDay", dayId: item.id })}><Pencil size={17} /></button>
                  <button className={`${iconButton} enabled:text-red-300`} type="button" disabled={draft.days.length <= 1} aria-label={`Excluir ${item.name}`} onClick={() => setPanel({ kind: "deleteDay", dayId: item.id })}><Trash2 size={17} /></button>
                </div>
              </div>
            </li>)}
          </ol>
          {draft.days.length === 1 && <p className="text-sm text-zinc-400">Mantenha pelo menos uma divisão na ficha.</p>}
          <p role="status" className="sr-only">{status}</p>
          <button type="button" className={`${secondary} w-full`} onClick={() => setPanel({ kind: "addDay" })}><Plus size={18} /> Adicionar divisão</button>
        </div>] as const
      case "exercise":
        return [current.editing ? "Editar exercício" : "Adicionar exercício", target?.name || "Configuração do exercício", <ExerciseForm
          exercise={current.exercise}
          editing={current.editing}
          canDelete={Boolean(target && target.exercises.length > 1)}
          onApply={(value, duplicate) => {
            const item = duplicate ? { ...value, id: crypto.randomUUID() } : value
            updateDay(current.dayId, (workout) => ({
              ...workout,
              exercises: !current.editing ? [...workout.exercises, item]
                : workout.exercises.flatMap((old) => old.id !== current.exercise.id ? [old] : duplicate ? [old, item] : [item]),
            }))
            setStatus(duplicate ? "Exercício duplicado." : current.editing ? "Exercício atualizado." : "Exercício adicionado.")
            setPanel(null)
          }}
          onDelete={() => {
            if (!target || target.exercises.length <= 1) return
            updateDay(target.id, (workout) => ({ ...workout, exercises: workout.exercises.filter((exercise) => exercise.id !== current.exercise.id) }))
            setStatus("Exercício excluído.")
            setPanel(null)
          }}
        />] as const
      case "orderExercise": {
        const index = target?.exercises.findIndex((item) => item.id === current.exerciseId) ?? -1
        if (!target || index < 0) return null
        const item = target.exercises[index]
        return ["Reordenar exercício", item.name, <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-900 p-2 pl-3">
          <p role="status" className="text-sm text-zinc-200">Posição {index + 1} de {target.exercises.length}</p>
          <OrderButtons index={index} length={target.exercises.length} name={item.name} onMove={(direction) =>
            updateDay(target.id, (workout) => ({ ...workout, exercises: move(workout.exercises, index, direction) }))
          } />
        </div>] as const
      }
      case "deleteDay":
        return ["Excluir divisão?", `“${target?.name}” e seus exercícios serão removidos da ficha ao salvar.`, <Confirmation label="Excluir divisão" cancel={() => setPanel({ kind: "manage" })} confirm={() => {
          if (!target || draft.days.length <= 1) return
          const remaining = draft.days.filter((item) => item.id !== target.id)
          if (target.id === dayId) setDayId(remaining[Math.min(draft.days.indexOf(target), remaining.length - 1)].id)
          update((value) => ({ ...value, days: remaining }))
          setPanel({ kind: "manage" })
        }} />] as const
      case "discard":
        return ["Descartar alterações?", "As alterações não salvas serão perdidas.", <Confirmation label="Descartar alterações" cancel={() => setPanel(null)} confirm={onExit} />] as const
    }
  }

  const sheet = panel && renderPanel(panel)
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) closeEditor() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[52] bg-black/80 backdrop-blur-sm" />
        <Dialog.Content
          onOpenAutoFocus={(event) => { event.preventDefault(); heading.current?.focus() }}
          onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus() }}
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[53] mx-auto flex max-h-[90dvh] max-w-3xl flex-col overflow-hidden rounded-3xl border border-forge-border bg-forge-card text-white"
        >
          <header className="shrink-0 border-b border-zinc-800/80 pt-[env(safe-area-inset-top)]">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-8">
              <div className="flex min-w-0 items-center gap-2.5">
                <Dialog.Close disabled={busy} className={iconButton} aria-label="Voltar para minhas fichas"><ArrowLeft size={22} /></Dialog.Close>
                <div className="min-w-0">
                  <Dialog.Title ref={heading} tabIndex={-1} className={`rounded text-base font-bold ${focus}`}>{editing ? "Editar ficha" : "Nova ficha"}</Dialog.Title>
                  <Dialog.Description className="truncate text-sm text-zinc-400">{draft.name || "Ficha sem nome"}</Dialog.Description>
                </div>
              </div>
              <button type="button" aria-label="Configurações da ficha" disabled={busy} className={`${iconButton} gap-2 bg-zinc-900 sm:w-auto sm:px-3`} onClick={() => open({ kind: "settings" })}>
                <Settings2 size={19} /> <span className="hidden text-sm font-semibold sm:inline">Configurações</span>
              </button>
            </div>
          </header>

          <motion.div layoutScroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto grid max-w-5xl gap-8 px-4 pb-8 pt-6 sm:px-8 sm:pt-9 md:grid-cols-[minmax(0,1fr)_15rem]">
              <main className="min-w-0">
                <div className="mb-5 flex items-center gap-3">
                  <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-forge-accent/15 text-rose-400"><Layers3 size={21} /></span>
                  <div>
                    <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Divisões do treino</h2>
                    <p className="text-sm text-zinc-400">Organize os exercícios de cada divisão.</p>
                  </div>
                </div>
                <Tabs.Root value={day?.id ?? ""} onValueChange={(id) => { setDayId(id); setError("") }}>
                  <div className="flex min-w-0 items-center gap-2 border-b border-zinc-800">
                    <Tabs.List ref={tabs} aria-label="Divisões da ficha" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 py-1.5 [scrollbar-width:thin]">
                      {draft.days.map((item) => (
                        <Tabs.Trigger key={item.id} value={item.id} disabled={busy} title={item.name} className={`min-h-11 max-w-48 shrink-0 truncate rounded-xl px-3 text-sm font-semibold text-zinc-300 hover:bg-forge-pill data-[state=active]:bg-white data-[state=active]:text-black ${focus}`}>
                          {item.name || "Sem nome"}
                        </Tabs.Trigger>
                      ))}
                    </Tabs.List>
                    <button ref={addDivision} type="button" aria-label="Adicionar divisão" title="Adicionar divisão" disabled={busy} className={`${iconButton} bg-zinc-900`} onClick={() => open({ kind: "addDay" })}><Plus size={20} /></button>
                  </div>
                  <div className="flex items-center justify-end">
                    <button type="button" className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-right text-sm font-semibold text-zinc-300 hover:bg-zinc-900 ${focus}`} disabled={busy} onClick={() => open({ kind: "manage" })}>
                      <ListOrdered size={17} /> Gerenciar divisões
                    </button>
                  </div>
                  {day ? <Tabs.Content key={day.id} value={day.id} className={`rounded-lg ${focus}`}>
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <h3 className="text-base font-bold">Exercícios</h3>
                      <span className="rounded-md bg-zinc-800 px-2 py-1 text-xs font-semibold tabular-nums text-zinc-200">{count(day.exercises.length, "exercício", "exercícios")}</span>
                    </div>
                    {day.exercises.length ? (
                      <Reorder.Group
                        axis="y"
                        values={day.exercises.map((item) => item.id)}
                        onReorder={(order) => {
                          if (busy) return
                          updateDay(day.id, (item) => {
                            const byId = new Map(item.exercises.map((exercise) => [exercise.id, exercise]))
                            return { ...item, exercises: order.map((id) => byId.get(id)!) }
                          })
                        }}
                        className="space-y-2"
                      >
                        {day.exercises.map((exercise, index) => (
                          <ExerciseRow key={exercise.id} exercise={exercise} index={index} sortable={!busy && day.exercises.length > 1}
                            onEdit={() => { if (!busy) open({ kind: "exercise", dayId: day.id, exercise, editing: true }) }}
                            onOrder={() => open({ kind: "orderExercise", dayId: day.id, exerciseId: exercise.id })}
                          />
                        ))}
                      </Reorder.Group>
                    ) : <div className="rounded-2xl bg-[#141416] px-4 py-8 text-center sm:py-10">
                      <span aria-hidden="true" className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-zinc-800 text-[#70d59c]"><Dumbbell size={23} /></span>
                      <p className="font-bold">Nenhum exercício nesta divisão</p>
                      <p className="mt-1 text-sm text-zinc-400">Adicione um exercício com o nome que você quiser.</p>
                    </div>}
                    <button ref={addExercise} type="button" disabled={busy} className={`mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#173324] px-3 text-sm font-bold text-[#8ae3ae] hover:bg-[#204630] ${focus}`} onClick={() => open({ kind: "exercise", dayId: day.id, exercise: newExercise(), editing: false })}>
                      <Plus size={20} /> Adicionar exercício
                    </button>
                    {day.exercises.length > 1 && <p className="mt-3 flex items-start gap-2 text-sm text-zinc-400"><CircleHelp size={16} className="mt-0.5 shrink-0" /> Arraste pela alça ou toque nela para mudar a ordem.</p>}
                  </Tabs.Content> : <p className="py-4 text-sm text-zinc-300">Adicione uma divisão para começar.</p>}
                </Tabs.Root>
              </main>
              <aside className="hidden h-fit rounded-2xl bg-[#141416] p-4 md:block">
                <h2 className="mb-3 text-sm font-bold">Resumo da ficha</h2>
                <dl className="space-y-3 text-sm">
                  {[
                    { Icon: CalendarDays, label: "Ciclo", value: count(draft.weeks, "semana", "semanas") },
                    { Icon: Layers3, label: "Divisões", value: draft.days.length },
                    { Icon: Dumbbell, label: "Exercícios", value: allExercises },
                  ].map(({ Icon, label, value }) => <div key={label} className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-zinc-400"><Icon size={16} />{label}</dt>
                    <dd className="font-semibold text-zinc-100">{value}</dd>
                  </div>)}
                </dl>
              </aside>
            </div>
          </motion.div>
          <footer className="shrink-0 border-t border-zinc-800 bg-[#111113] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mx-auto max-w-5xl space-y-2 px-4 sm:px-8">
              {error && <FormError>{error}</FormError>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className="sr-only">{status}</p>
                <p className="hidden text-sm text-zinc-400 sm:block">{count(draft.days.length, "divisão", "divisões")} · {count(allExercises, "exercício", "exercícios")}</p>
                <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
                  <button type="button" disabled={busy} className={`${secondary} shrink-0 disabled:opacity-60`} onClick={closeEditor}>Cancelar</button>
                  <button type="button" disabled={busy} className={`${primary} flex-1 sm:min-w-40`} onClick={save}><Save size={17} /> {busy ? "Salvando…" : editing ? "Salvar alterações" : "Salvar ficha"}</button>
                </div>
              </div>
            </div>
          </footer>
          {sheet && panel && <PlanSheet title={sheet[0]} description={sheet[1]} onClose={() => setPanel(null)} restoreFocus={() => {
            const opener = panelOpener.current
            if (opener?.isConnected) opener.focus()
            else (addExercise.current ?? addDivision.current ?? heading.current)?.focus()
          }}><div key={panel.kind}>{sheet[2]}</div></PlanSheet>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Confirmation({ label, cancel, confirm }: { label: string; cancel: () => void; confirm: () => void }) {
  return <div className="flex flex-wrap justify-end gap-2">
    <button type="button" className={secondary} onClick={cancel}>Cancelar</button>
    <button type="button" className={`${secondary} bg-red-950 text-red-100 hover:bg-red-900`} onClick={confirm}>{label}</button>
  </div>
}

// atualizando commit
