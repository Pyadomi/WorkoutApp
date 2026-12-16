import { Flame } from "lucide-react"
import type { ReactNode } from "react"

export const panel = "rounded-3xl border border-forge-border bg-forge-card"
export const iconButton = "grid size-11 shrink-0 place-items-center rounded-full text-zinc-200 hover:bg-forge-pill"
export const whiteButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-extrabold text-black disabled:opacity-50"
export const tabButton = "min-h-11 border-b-2 px-1 text-sm font-bold hover:text-white"
export const tabColor = (selected: boolean) => selected ? "border-white text-white" : "border-transparent text-forge-muted"

export function ForgeHeader({ title, count, action }: { title: string; count: number | null; action?: ReactNode }) {
  return <header className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center gap-1 px-4">
    <div className="flex items-center gap-1.5 text-sm font-extrabold" aria-label={count === null ? "Consistência indisponível" : `${count} treinos na sequência atual, com tolerância de quatro dias`} title="Treinos consecutivos com intervalo máximo de 4 dias">
      <Flame size={20} className="fill-forge-accent/20 text-forge-accent" aria-hidden="true" />
      <span>{count === null ? "—" : `${count} ${count === 1 ? "treino" : "treinos"}`}</span>
    </div>
    <h1 className="text-center text-base font-extrabold tracking-tight">{title}</h1>
    <div className="flex items-center justify-end">{action}</div>
  </header>
}

export function WeekStrip({ selected, onSelect, dates }: { selected: string; onSelect: (day: string) => void; dates: Date[] }) {
  return <div className="grid grid-cols-7 gap-1" aria-label="Calendário desta semana">
    {dates.map((date) => {
      const key = date.toDateString()
      return <button key={key} aria-pressed={selected === key}
        aria-label={date.toLocaleDateString("pt-BR", { dateStyle: "full" })}
        onClick={() => onSelect(key)}
        className={`grid min-h-12 place-content-center gap-0.5 rounded-2xl border text-center ${selected === key ? "border-forge-border bg-forge-card text-white" : "border-transparent text-forge-muted hover:bg-forge-surface"}`}>
        <span className="text-xs capitalize">{date.toLocaleDateString("pt-BR", { weekday: "short" }).slice(0, 3)}</span>
        <span className="text-sm font-extrabold tabular-nums">{date.getDate()}</span>
      </button>
    })}
  </div>
}
