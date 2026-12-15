import { Flame } from "lucide-react"
import type { ReactNode } from "react"

export const panel = "rounded-3xl border border-forge-border bg-forge-card"
export const iconButton = "grid size-11 shrink-0 place-items-center rounded-full text-zinc-200 hover:bg-forge-pill"
export const whiteButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-extrabold text-black disabled:opacity-50"
export const tabButton = "min-h-11 border-b-2 px-1 text-sm font-bold hover:text-white"
export const tabColor = (selected: boolean) => selected ? "border-white text-white" : "border-transparent text-forge-muted"

export function ForgeHeader({ title, count, action }: { title: string; count: number | null; action?: ReactNode }) {
  return <header className="grid min-h-14 grid-cols-[1fr_auto_1fr] items-center gap-1 px-4">
    <div className="flex items-center gap-1.5 text-sm font-extrabold" aria-label={count === null ? "Consistência indisponível" : `${count} treinos concluídos nos últimos 12 meses`}>
      <Flame size={20} className="fill-forge-accent/20 text-forge-accent" aria-hidden="true" />
      {count ?? "—"}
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

export function Anatomy({ name }: { name: string }) {
  const lower = /lower|legs?|pernas?|quadr[ií]ceps|gl[uú]teos|inferiores/i.test(name)
  const upper = /upper|push|pull|peito|ombros|costas|superiores/i.test(name)
  const neutral = "#4b5563"
  const accent = "#f43f5e"
  return <svg viewBox="0 0 120 130" className="h-25 w-22 shrink-0" aria-hidden="true">
    <path fill={neutral} d="M48 16H72L78 30H42ZM22 54L15 84L23 86L32 56ZM98 54L105 84L97 86L88 56Z" />
    <path fill={upper ? accent : neutral} d="M36 30C26 32 22 42 22 52L34 50L40 34ZM84 30C94 32 98 42 98 52L86 50L80 34ZM41 32H59V50C51 51 43 48 40 42ZM79 32H61V50C69 51 77 48 80 42Z" />
    <path fill="#5c2b32" d="M47 53h11v10H47zm15 0h11v10H62zM48 65h10v10H48zm14 0h10v10H62zM49 77h9v11h-9zm13 0h9v11h-9z" />
    <path fill={lower ? accent : neutral} d="M43 92H58L55 124H41ZM77 92H62L65 124H79Z" />
  </svg>
}
