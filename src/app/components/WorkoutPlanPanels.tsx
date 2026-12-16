import { useEffect, useRef, useState } from "react"
import type { CSSProperties, FormEvent, ReactNode } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { ChevronDown, Copy, Minus, Plus, Trash2, X } from "lucide-react"
import type { Cycle, Exercise } from "../types"

export const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
export const iconButton = `inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:text-zinc-600 disabled:hover:bg-transparent ${focus}`
export const primary = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-extrabold text-black hover:bg-zinc-200 disabled:opacity-60 ${focus}`
export const secondary = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-forge-border bg-forge-surface px-4 py-2.5 text-sm font-semibold text-zinc-100 hover:bg-forge-pill ${focus}`
const field = `mt-2 min-h-11 w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-white placeholder:text-zinc-400 ${focus}`

export function PlanSheet({ title, description, children, onClose, restoreFocus }: {
  title: string
  description: string
  children: ReactNode
  onClose: () => void
  restoreFocus: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [viewport, setViewport] = useState<{ height: number; bottom: number }>()
  useEffect(() => { heading.current?.focus() }, [title])
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const sync = () => setViewport({
      height: view.height,
      bottom: Math.max(0, window.innerHeight - view.height - view.offsetTop),
    })
    sync()
    view.addEventListener("resize", sync)
    view.addEventListener("scroll", sync)
    return () => {
      view.removeEventListener("resize", sync)
      view.removeEventListener("scroll", sync)
    }
  }, [])
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/75 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150" />
        <Dialog.Content
          style={viewport ? { "--sheet-height": `${viewport.height}px`, "--sheet-bottom": `${viewport.bottom}px` } as CSSProperties : undefined}
          onOpenAutoFocus={(event) => { event.preventDefault(); heading.current?.focus() }}
          onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus() }}
          className="fixed inset-x-0 bottom-[var(--sheet-bottom,0px)] z-[71] mx-auto flex max-h-[min(100dvh,var(--sheet-height,100dvh))] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-zinc-800 bg-[#141416] text-white motion-safe:animate-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-150 sm:inset-x-4 sm:bottom-auto sm:top-1/2 sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] sm:-translate-y-1/2 sm:rounded-2xl"
        >
          <div className="shrink-0 px-4 pb-4 pt-3 sm:px-6 sm:pt-5">
            <div aria-hidden="true" className="mx-auto mb-3 h-1 w-9 rounded-full bg-zinc-600 sm:hidden" />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Dialog.Title ref={heading} tabIndex={-1} className={`rounded text-xl font-bold ${focus}`}>{title}</Dialog.Title>
                <Dialog.Description className="mt-1 break-words text-sm text-zinc-400">{description}</Dialog.Description>
              </div>
              <Dialog.Close className={iconButton} aria-label="Fechar painel"><X size={20} /></Dialog.Close>
            </div>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function FormError({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-lg bg-red-950/50 px-3 py-2.5 text-sm text-red-200">{children}</p>
}

export function PlanSettings({ plan, onApply }: {
  plan: Cycle
  onApply: (changes: Pick<Cycle, "name" | "description" | "weeks">) => void
}) {
  const [name, setName] = useState(plan.name)
  const [description, setDescription] = useState(plan.description ?? "")
  const [weeks, setWeeks] = useState(String(plan.weeks))
  const [error, setError] = useState("")
  return (
    <form noValidate className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      if (!name.trim()) return setError("Informe o nome da ficha.")
      if (!Number.isInteger(Number(weeks)) || Number(weeks) < 1 || Number(weeks) > 52) return setError("A duração deve ser de 1 a 52 semanas.")
      onApply({ name: name.trim(), description, weeks: Number(weeks) })
    }}>
      <label className="block text-sm font-semibold">Nome da ficha
        <input required className={field} maxLength={80} placeholder="Ex.: Hipertrofia" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block text-sm font-semibold">Descrição <span className="font-normal text-zinc-400">(opcional)</span>
        <textarea className={field} rows={2} maxLength={300} placeholder="Objetivo ou contexto da ficha" value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="block text-sm font-semibold">Duração do ciclo (semanas)
        <input required className={`${field} block max-w-32`} type="number" inputMode="numeric" min={1} max={52} value={weeks} onChange={(e) => setWeeks(e.target.value)} />
      </label>
      {error && <FormError>{error}</FormError>}
      <button className={`${primary} w-full`} type="submit">Aplicar configurações</button>
    </form>
  )
}

export function DayNameForm({ name, editing, onApply }: { name: string; editing: boolean; onApply: (name: string) => void }) {
  const [value, setValue] = useState(name)
  const [error, setError] = useState(false)
  return (
    <form noValidate className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      if (!value.trim()) return setError(true)
      onApply(value.trim())
    }}>
      <label className="block text-sm font-semibold">Nome da divisão
        <input required className={field} maxLength={60} placeholder="Ex.: Treino A" value={value} onChange={(event) => setValue(event.target.value)} />
      </label>
      {error && <FormError>Informe o nome da divisão.</FormError>}
      <button type="submit" className={`${primary} w-full`}>{editing ? "Renomear divisão" : "Criar divisão"}</button>
    </form>
  )
}

export function validExercise(exercise: Exercise) {
  return Boolean(exercise.name.trim() && exercise.repsTarget.trim() && Number.isInteger(exercise.sets) && exercise.sets >= 1)
}

export function ExerciseForm({ exercise, editing, canDelete, onApply, onDelete }: {
  exercise: Exercise
  editing: boolean
  canDelete: boolean
  onApply: (exercise: Exercise, duplicate: boolean) => void
  onDelete: () => void
}) {
  const [name, setName] = useState(exercise.name)
  const [sets, setSets] = useState(String(exercise.sets))
  const [reps, setReps] = useState(exercise.repsTarget)
  const [rest, setRest] = useState(exercise.restSeconds == null ? "" : String(exercise.restSeconds))
  const [notes, setNotes] = useState(exercise.notes ?? "")
  const [showNotes, setShowNotes] = useState(false)
  const [error, setError] = useState("")
  const [confirmDelete, setConfirmDelete] = useState(false)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const cancelDelete = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (confirmDelete) cancelDelete.current?.focus() }, [confirmDelete])

  const apply = (duplicate: boolean) => {
    const next = { ...exercise, name: name.trim(), sets: Number(sets), repsTarget: reps.trim() }
    if (!validExercise(next)) return setError("Informe o nome, as repetições e pelo menos uma série (número inteiro).")
    if (rest !== "" && (!Number.isInteger(Number(rest)) || Number(rest) < 1) && Number(rest) !== exercise.restSeconds)
      return setError("Informe o descanso em segundos inteiros, ou deixe o campo em branco.")
    if (rest !== "" || exercise.restSeconds !== undefined) next.restSeconds = rest === "" ? undefined : Number(rest)
    if (notes !== "" || exercise.notes !== undefined) next.notes = notes || undefined
    onApply(next, duplicate)
  }
  const submit = (event: FormEvent) => { event.preventDefault(); apply(false) }

  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      <label className="block text-sm font-semibold">Nome do exercício
        <input required className={field} placeholder="Ex.: Supino com halteres" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div>
        <label htmlFor="plan-exercise-sets" className="text-sm font-semibold">Séries</label>
        <div className="mt-2 flex w-fit items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 p-0.5">
          <button type="button" className={iconButton} aria-label="Diminuir séries" disabled={Number(sets) <= 1} onClick={() => setSets(String(Math.max(1, Number(sets) - 1)))}><Minus size={18} /></button>
          <input id="plan-exercise-sets" required type="number" inputMode="numeric" min={1} value={sets} onChange={(e) => setSets(e.target.value)} className={`min-h-11 w-16 rounded-lg bg-transparent text-center text-base font-bold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none ${focus}`} />
          <button type="button" className={iconButton} aria-label="Aumentar séries" onClick={() => setSets(String(Math.max(1, Number(sets) + 1)))}><Plus size={18} /></button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0 text-sm font-semibold">Repetições
          <input required className={field} maxLength={20} placeholder="Ex.: 8–12" value={reps} onChange={(e) => setReps(e.target.value)} />
          <span className="mt-1 block font-normal text-zinc-400">Número ou intervalo</span>
        </label>
        <label className="min-w-0 text-sm font-semibold">Descanso (s)
          <input className={field} type="number" inputMode="numeric" min={1} placeholder="Ex.: 90" value={rest} onChange={(e) => setRest(e.target.value)} />
          <span className="mt-1 block font-normal text-zinc-400">Opcional</span>
        </label>
      </div>
      <div>
        <button type="button" aria-expanded={showNotes} aria-controls="plan-exercise-notes" className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-zinc-800 px-3 text-left text-sm font-semibold ${focus}`} onClick={() => setShowNotes(!showNotes)}>
          {notes ? "Observações · preenchidas" : "Observações (opcional)"}
          <ChevronDown size={18} className={showNotes ? "rotate-180" : ""} />
        </button>
        <div id="plan-exercise-notes" hidden={!showNotes}>
          <textarea aria-label="Observações do exercício" className={field} rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      {error && <FormError>{error}</FormError>}
      <button type="submit" className={`${primary} w-full`}>{editing ? "Aplicar alterações" : "Adicionar exercício"}</button>
      {editing && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${secondary} flex-1`} onClick={() => apply(true)}><Copy size={16} /> Duplicar</button>
          <button ref={deleteButton} type="button" className={`${secondary} flex-1 text-red-200 disabled:text-zinc-500`} disabled={!canDelete} aria-expanded={confirmDelete} aria-controls="plan-exercise-delete" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Excluir</button>
          {!canDelete && <p className="w-full text-sm text-zinc-400">A divisão precisa de pelo menos um exercício.</p>}
        </div>
      )}
      {editing && <div id="plan-exercise-delete" hidden={!confirmDelete} className="rounded-xl bg-red-950/40 p-3">
        <p className="text-sm text-red-100">Excluir “{exercise.name}” da ficha? A remoção será aplicada ao salvar.</p>
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <button ref={cancelDelete} type="button" className={secondary} onClick={() => {
            setConfirmDelete(false)
            deleteButton.current?.focus()
          }}>Cancelar exclusão</button>
          <button type="button" className={`${secondary} bg-red-950 text-red-100 hover:bg-red-900`} onClick={onDelete}>Excluir exercício</button>
        </div>
      </div>}
    </form>
  )
}

//atualizando commit
