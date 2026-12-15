import { useRef, useState } from "react"
import type { Cycle } from "../types"
import { Icons } from "./Icons"
import { WorkoutPlanEditor } from "./WorkoutPlanEditor"
import { focus, primary } from "./WorkoutPlanPanels"

interface WorkoutPlansProps {
  plans: Cycle[]
  activePlanId: string
  initialEditPlan?: string
  saving: boolean
  onSave: (plan: Cycle) => Promise<boolean>
  onActivate: (planId: string) => Promise<boolean>
  onDelete: (planId: string) => Promise<boolean>
}

export function WorkoutPlans({
  plans,
  activePlanId,
  initialEditPlan,
  saving,
  onSave,
  onActivate,
  onDelete,
}: WorkoutPlansProps) {
  const [editor, setEditor] = useState<{ plan?: Cycle } | null>(() => {
    const plan = plans.find((item) => item.id === initialEditPlan)
    return plan ? { plan } : null
  })
  const opener = useRef<HTMLElement | null>(null)
  const newButton = useRef<HTMLButtonElement>(null)

  function startEditing(plan?: Cycle) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setEditor({ plan })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-zinc-400">Seus planejamentos</p>
        </div>
        <button
          type="button"
          ref={newButton}
          disabled={saving}
          onClick={() => startEditing()}
          className={primary}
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
          <p className="my-2 text-sm text-zinc-400">
            Monte livremente suas divisões e exercícios.
          </p>
          <button
            type="button"
            onClick={() => startEditing()}
            className={primary}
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
              className={`bg-forge-surface rounded-2xl overflow-hidden border ${
                isActive ? "border-forge-accent/70" : "border-forge-border"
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
                        <span className="shrink-0 rounded-full bg-forge-accent px-2 py-0.5 text-xs font-bold text-white">
                          Ativa
                        </span>
                      )}
                    </div>
                    {plan.description && (
                      <p className="mt-1 break-words text-sm text-zinc-400">
                        {plan.description}
                      </p>
                    )}
                    <p className="mt-2 text-sm text-zinc-400">
                      {plan.days.length} {plan.days.length === 1 ? "divisão" : "divisões"} •{" "}
                      {exerciseCount} {exerciseCount === 1 ? "exercício" : "exercícios"} •{" "}
                      {plan.weeks} {plan.weeks === 1 ? "semana" : "semanas"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => startEditing(plan)}
                      className={`min-h-11 rounded-lg bg-zinc-900 px-3 text-sm font-bold text-zinc-200 ${focus}`}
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
                      className={`grid size-11 place-items-center rounded-lg bg-zinc-900 text-zinc-300 hover:text-red-400 ${focus}`}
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
                        <span className="font-mono text-sm font-bold text-[#70d59c]">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0 break-words text-sm font-bold text-zinc-200">
                          {day.name}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 break-words pl-6 text-sm text-zinc-400">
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
                    className={`mt-3 min-h-11 w-full rounded-xl border border-[#22a05e]/30 text-sm font-bold text-[#70d59c] hover:bg-[#22a05e]/10 disabled:opacity-50 ${focus}`}
                  >
                    Ativar ficha
                  </button>
                )}
              </div>
            </article>
          )
        })
      )}
      {editor && <WorkoutPlanEditor
        plan={editor.plan}
        saving={saving}
        onSave={onSave}
        onExit={() => setEditor(null)}
        restoreFocus={() => (opener.current?.isConnected ? opener.current : newButton.current)?.focus()}
      />}
    </div>
  )
}

//atualizando commit
