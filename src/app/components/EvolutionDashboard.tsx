import type { WeighIn } from "../bodyEvolution"
import type { Session } from "../types"
import { EvolutionSummary } from "./EvolutionSummary"
import { WorkoutHistory } from "./WorkoutHistory"

interface EvolutionDashboardProps {
  sessions: Session[]
  onDelete: (session: Session) => Promise<boolean>
  view: "evolution" | "history"
  weighIns: WeighIn[] | null
}

export function EvolutionDashboard({
  sessions,
  onDelete,
  view,
  weighIns,
}: EvolutionDashboardProps) {
  return view === "history"
    ? <WorkoutHistory sessions={sessions} onDelete={onDelete} />
    : <EvolutionSummary sessions={sessions} weighIns={weighIns} />
}
