import { useState } from "react"
import { toast } from "sonner"
import { Cycle, Exercise, WorkoutDay } from "../types"
import { Icons } from "./Icons"

interface WorkoutPlansProps {
  plans: Cycle[]
  activePlanId: string
  saving: boolean
  onSave: (plan: Cycle) => Promise<boolean>
  onActivate: (planId: string) => Promise<boolean>
  onDelete: (planId: string) => Promise<boolean>
}

const createExercise = (): Exercise => ({
  id: crypto.randomUUID(),
  name: "",
  sets: 3,
  repsTarget: "8-12",
})

const createDay = (): WorkoutDay => ({
  id: crypto.randomUUID(),
  name: "",
  exercises: [createExercise()],
})

const createPlan = (): Cycle => ({
  id: crypto.randomUUID(),
  user_id: "",
  name: "",
  description: "",
  weeks: 8,
  days: [createDay()],
  is_active: false,
})

function moveItem<T>(items: T[], index: number, direction: -1 | 1) {
  const destination = index + direction
  if (destination < 0 || destination >= items.length) return items
  const next = [...items]
  ;[next[index], next[destination]] = [next[destination], next[index]]
  return next
}

export function WorkoutPlans({
  plans,
  activePlanId,
  saving,
  onSave,
  onActivate,
  onDelete,
}: WorkoutPlansProps) {
  const [draft, setDraft] = useState<Cycle | null>(null)

  const startEditing = (plan?: Cycle) => {
    setDraft(plan ? structuredClone(plan) : createPlan())
  }

  const updateDay = (dayIndex: number, changes: Partial<WorkoutDay>) => {
    if (!draft) return
    const days = draft.days.map((day, index) =>
      index === dayIndex ? { ...day, ...changes } : day,
    )
    setDraft({ ...draft, days })
  }

  const updateExercise = (
    dayIndex: number,
    exerciseIndex: number,
    changes: Partial<Exercise>,
  ) => {
    if (!draft) return
    const day = draft.days[dayIndex]
    const exercises = day.exercises.map((exercise, index) =>
      index === exerciseIndex ? { ...exercise, ...changes } : exercise,
    )
    updateDay(dayIndex, { exercises })
  }

  const removeDay = (dayIndex: number) => {
    if (!draft) return
    if (draft.days.length === 1) {
      toast.error("A ficha precisa ter pelo menos uma divisão")
      return
    }
    setDraft({
      ...draft,
      days: draft.days.filter((_, index) => index !== dayIndex),
    })
  }

  const removeExercise = (dayIndex: number, exerciseIndex: number) => {
    if (!draft) return
    const day = draft.days[dayIndex]
    if (day.exercises.length === 1) {
      toast.error("A divisão precisa ter pelo menos um exercício")
      return
    }
    updateDay(dayIndex, {
      exercises: day.exercises.filter((_, index) => index !== exerciseIndex),
    })
  }

  const saveDraft = async () => {
    if (!draft) return
    if (!draft.name.trim()) {
      toast.error("Informe o nome da ficha")
      return
    }
    if (draft.days.some((day) => !day.name.trim())) {
      toast.error("Todas as divisões precisam de um nome")
      return
    }
    if (
      draft.days.some((day) =>
        day.exercises.some(
          (exercise) =>
            !exercise.name.trim() ||
            !exercise.repsTarget.trim() ||
            !Number.isInteger(exercise.sets) ||
            exercise.sets < 1,
        ),
      )
    ) {
      toast.error("Preencha nome, séries e repetições de todos os exercícios")
      return
    }

    const normalized: Cycle = {
      ...draft,
      name: draft.name.trim(),
      description: draft.description?.trim() || "",
      weeks: Math.max(1, Math.min(52, Math.round(draft.weeks))),
      days: draft.days.map((day) => ({
        ...day,
        name: day.name.trim(),
        exercises: day.exercises.map((exercise) => ({
          ...exercise,
          name: exercise.name.trim(),
          repsTarget: exercise.repsTarget.trim(),
          notes: exercise.notes?.trim() || undefined,
          restSeconds: exercise.restSeconds
            ? Math.max(1, Math.round(exercise.restSeconds))
            : undefined,
        })),
      })),
    }

    if (await onSave(normalized)) setDraft(null)
  }

  if (draft) {
    const existing = plans.some((plan) => plan.id === draft.id)
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[9px] font-mono text-[#22a05e] uppercase">
              {existing ? "Editar ficha" : "Nova ficha"}
            </span>
            <h2 className="text-sm font-black text-white uppercase font-mono">
              Configuração do treino
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDraft(null)}
            className="p-2 text-zinc-500 hover:text-white"
            aria-label="Fechar editor"
          >
            <Icons.Close />
          </button>
        </div>

        <section className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4 space-y-3">
          <label className="block">
            <span className="text-[9px] font-mono text-zinc-500 uppercase">
              Nome da ficha
            </span>
            <input
              value={draft.name}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
              maxLength={80}
              placeholder="Ex.: Hipertrofia Cutting"
              className="mt-1.5 w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#22a05e]"
            />
          </label>
          <label className="block">
            <span className="text-[9px] font-mono text-zinc-500 uppercase">
              Descrição opcional
            </span>
            <textarea
              value={draft.description || ""}
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
              maxLength={300}
              rows={2}
              placeholder="Objetivo ou contexto desta ficha"
              className="mt-1.5 w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#22a05e]"
            />
          </label>
          <label className="block">
            <span className="text-[9px] font-mono text-zinc-500 uppercase">
              Duração do ciclo em semanas
            </span>
            <input
              type="number"
              min={1}
              max={52}
              value={draft.weeks}
              onChange={(event) =>
                setDraft({ ...draft, weeks: Number(event.target.value) || 1 })
              }
              className="mt-1.5 w-24 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#22a05e]"
            />
          </label>
        </section>

        {draft.days.map((day, dayIndex) => (
          <section
            key={day.id}
            className="bg-zinc-950 border border-zinc-900 rounded-2xl overflow-hidden"
          >
            <div className="p-3 border-b border-zinc-900 bg-zinc-900/30">
              <div className="flex gap-2 items-center">
                <span className="h-6 w-6 shrink-0 rounded-lg bg-[#22a05e]/10 text-[#22a05e] flex items-center justify-center text-[10px] font-black">
                  {dayIndex + 1}
                </span>
                <input
                  value={day.name}
                  onChange={(event) =>
                    updateDay(dayIndex, { name: event.target.value })
                  }
                  maxLength={60}
                  placeholder="Nome da divisão"
                  className="min-w-0 flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-[#22a05e]"
                />
                <div className="flex">
                  <button
                    type="button"
                    disabled={dayIndex === 0}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        days: moveItem(draft.days, dayIndex, -1),
                      })
                    }
                    className="p-1.5 text-zinc-500 disabled:opacity-20"
                    aria-label="Mover divisão para cima"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={dayIndex === draft.days.length - 1}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        days: moveItem(draft.days, dayIndex, 1),
                      })
                    }
                    className="p-1.5 text-zinc-500 disabled:opacity-20"
                    aria-label="Mover divisão para baixo"
                  >
                    ↓
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeDay(dayIndex)}
                  className="p-1.5 text-zinc-600 hover:text-red-400"
                  aria-label="Excluir divisão"
                >
                  <Icons.Trash />
                </button>
              </div>
            </div>

            <div className="p-3 space-y-3">
              {day.exercises.map((exercise, exerciseIndex) => (
                <div
                  key={exercise.id}
                  className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-mono text-[#22a05e] uppercase">
                      Exercício {exerciseIndex + 1}
                    </span>
                    <div className="flex items-center">
                      <button
                        type="button"
                        disabled={exerciseIndex === 0}
                        onClick={() =>
                          updateDay(dayIndex, {
                            exercises: moveItem(
                              day.exercises,
                              exerciseIndex,
                              -1,
                            ),
                          })
                        }
                        className="p-1.5 text-zinc-500 disabled:opacity-20"
                        aria-label="Mover exercício para cima"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={exerciseIndex === day.exercises.length - 1}
                        onClick={() =>
                          updateDay(dayIndex, {
                            exercises: moveItem(
                              day.exercises,
                              exerciseIndex,
                              1,
                            ),
                          })
                        }
                        className="p-1.5 text-zinc-500 disabled:opacity-20"
                        aria-label="Mover exercício para baixo"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => removeExercise(dayIndex, exerciseIndex)}
                        className="p-1.5 text-zinc-600 hover:text-red-400"
                        aria-label="Excluir exercício"
                      >
                        <Icons.Trash />
                      </button>
                    </div>
                  </div>
                  <input
                    value={exercise.name}
                    onChange={(event) =>
                      updateExercise(dayIndex, exerciseIndex, {
                        name: event.target.value,
                      })
                    }
                    maxLength={100}
                    placeholder="Nome do exercício"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#22a05e]"
                  />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <label>
                      <span className="text-[8px] text-zinc-500 uppercase">
                        Séries
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={20}
                        value={exercise.sets}
                        onChange={(event) =>
                          updateExercise(dayIndex, exerciseIndex, {
                            sets: Number(event.target.value) || 1,
                          })
                        }
                        className="mt-1 min-h-11 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-base text-white focus-visible:outline-[#58c98b]"
                      />
                    </label>
                    <label>
                      <span className="text-[8px] text-zinc-500 uppercase">
                        Repetições
                      </span>
                      <input
                        value={exercise.repsTarget}
                        onChange={(event) =>
                          updateExercise(dayIndex, exerciseIndex, {
                            repsTarget: event.target.value,
                          })
                        }
                        maxLength={20}
                        placeholder="8-12"
                        className="mt-1 min-h-11 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-base text-white focus-visible:outline-[#58c98b]"
                      />
                    </label>
                    <label>
                      <span className="text-[8px] text-zinc-500 uppercase">
                        Descanso (s)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={3600}
                        value={exercise.restSeconds || ""}
                        onChange={(event) =>
                          updateExercise(dayIndex, exerciseIndex, {
                            restSeconds: event.target.value
                              ? Number(event.target.value)
                              : undefined,
                          })
                        }
                        placeholder="90"
                        className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-white focus:outline-none focus:border-[#22a05e]"
                      />
                    </label>
                  </div>
                  <textarea
                    value={exercise.notes || ""}
                    onChange={(event) =>
                      updateExercise(dayIndex, exerciseIndex, {
                        notes: event.target.value,
                      })
                    }
                    maxLength={300}
                    rows={2}
                    placeholder="Observações opcionais"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#22a05e]"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  updateDay(dayIndex, {
                    exercises: [...day.exercises, createExercise()],
                  })
                }
                className="w-full border border-dashed border-zinc-800 rounded-xl py-2.5 text-[10px] font-bold text-zinc-400 hover:border-[#22a05e] hover:text-[#22a05e] flex items-center justify-center gap-1.5"
              >
                <Icons.Plus /> Adicionar exercício
              </button>
            </div>
          </section>
        ))}

        <button
          type="button"
          onClick={() =>
            setDraft({ ...draft, days: [...draft.days, createDay()] })
          }
          className="w-full border border-dashed border-zinc-800 rounded-xl py-3 text-xs font-bold text-zinc-400 hover:border-[#22a05e] hover:text-[#22a05e] flex items-center justify-center gap-2"
        >
          <Icons.Plus /> Adicionar divisão
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setDraft(null)}
            disabled={saving}
            className="py-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-zinc-400 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={saveDraft}
            disabled={saving}
            className="py-3 rounded-xl bg-[#22a05e] text-black text-xs font-black uppercase disabled:opacity-50"
          >
            {saving ? "Salvando..." : "Salvar ficha"}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-black text-white uppercase font-mono">
            Minhas fichas
          </h2>
          <p className="text-[10px] text-zinc-500">
            Crie e escolha o planejamento usado nos treinos
          </p>
        </div>
        <button
          type="button"
          onClick={() => startEditing()}
          className="bg-[#22a05e] text-black px-3 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5"
        >
          <Icons.Plus /> Nova ficha
        </button>
      </div>

      {plans.length === 0 ? (
        <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-8 text-center">
          <div className="mx-auto mb-3 h-10 w-10 rounded-xl bg-[#22a05e]/10 text-[#22a05e] flex items-center justify-center">
            <Icons.Clipboard />
          </div>
          <h3 className="text-sm font-bold text-white">
            Nenhuma ficha cadastrada
          </h3>
          <p className="text-xs text-zinc-500 mt-1 mb-4">
            Monte livremente suas divisões e exercícios.
          </p>
          <button
            type="button"
            onClick={() => startEditing()}
            className="bg-[#22a05e] text-black px-4 py-2.5 rounded-xl text-[10px] font-black uppercase"
          >
            Criar primeira ficha
          </button>
        </div>
      ) : (
        plans.map((plan) => {
          const isActive = plan.id === activePlanId
          const exerciseCount = plan.days.reduce(
            (total, day) => total + day.exercises.length,
            0,
          )
          return (
            <article
              key={plan.id}
              className={`bg-zinc-950 rounded-2xl overflow-hidden border ${
                isActive ? "border-[#22a05e]/60" : "border-zinc-900"
              }`}
            >
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-white truncate">
                        {plan.name}
                      </h3>
                      {isActive && (
                        <span className="shrink-0 text-[8px] font-black uppercase text-[#22a05e] bg-[#22a05e]/10 border border-[#22a05e]/20 rounded px-1.5 py-0.5">
                          Ativa
                        </span>
                      )}
                    </div>
                    {plan.description && (
                      <p className="text-[10px] text-zinc-500 mt-1">
                        {plan.description}
                      </p>
                    )}
                    <p className="text-[9px] font-mono text-zinc-600 mt-2">
                      {plan.days.length} divisões • {exerciseCount} exercícios •{" "}
                      {plan.weeks} semanas
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => startEditing(plan)}
                      className="px-2 py-1.5 rounded-lg bg-zinc-900 text-[9px] font-bold text-zinc-400"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={async () => {
                        if (
                          window.confirm(
                            `Excluir a ficha "${plan.name}"? Esta ação não pode ser desfeita. O histórico de treinos será preservado.`,
                          )
                        ) {
                          await onDelete(plan.id)
                        }
                      }}
                      className="p-1.5 rounded-lg bg-zinc-900 text-zinc-600 hover:text-red-400"
                      aria-label={`Excluir ${plan.name}`}
                    >
                      <Icons.Trash />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {plan.days.map((day, index) => (
                    <div
                      key={day.id}
                      className="bg-zinc-900/50 rounded-xl px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-mono font-bold text-[#22a05e]">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="text-[11px] font-bold text-zinc-200">
                          {day.name}
                        </span>
                      </div>
                      <p className="text-[9px] text-zinc-600 mt-1 pl-6 line-clamp-2">
                        {day.exercises
                          .map((exercise) => exercise.name)
                          .join(" · ")}
                      </p>
                    </div>
                  ))}
                </div>

                {!isActive && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onActivate(plan.id)}
                    className="mt-3 w-full py-2.5 rounded-xl border border-[#22a05e]/30 text-[#22a05e] text-[10px] font-black uppercase hover:bg-[#22a05e]/10 disabled:opacity-50"
                  >
                    Ativar ficha
                  </button>
                )}
              </div>
            </article>
          )
        })
      )}
    </div>
  )
}
