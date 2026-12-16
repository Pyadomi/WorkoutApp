import type { Post, Session } from "./types"
import { sessionDate, workoutSessionMetrics } from "./workoutAnalytics"

export function workoutShareDetails(session: Session) {
  const { exercises, sets, volume } = workoutSessionMetrics(session)
  const seconds = session.duration_seconds ?? 0
  const date = sessionDate(session)
  const duration = [
    Math.floor(seconds / 3600) && `${Math.floor(seconds / 3600)} h`,
    Math.floor((seconds % 3600) / 60) && `${Math.floor((seconds % 3600) / 60)} min`,
    (seconds % 60 || seconds === 0) && `${seconds % 60} s`,
  ].filter(Boolean).join(" ")
  return {
    name: session.day_name_snapshot,
    volume: `${volume.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kg`,
    exercises: `${exercises} ${exercises === 1 ? "exercício" : "exercícios"}`,
    sets: `${sets} ${sets === 1 ? "série" : "séries"}`,
    duration,
    date: date.toLocaleDateString("pt-BR"),
    time: date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
  }
}

export type WorkoutDetails = ReturnType<typeof workoutShareDetails>

export function workoutShareText(details: WorkoutDetails) {
  return `${details.name} — treino concluído no Redefit\n${details.volume} de volume · ${details.exercises} · ${details.sets} · ${details.duration}\n${details.date}`
}

export function postShareText(post: Post) {
  // A rota de detalhe exige autenticação; o conteúdo compartilhado independe de um link.
  return [
    `${post.user_name}${post.user_tag ? ` (${post.user_tag})` : ""} no Redefit`,
    post.workout_name,
    post.caption,
  ].filter(Boolean).join("\n")
}

export function supportsFileShare(file: File) {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false
  try {
    return navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

export function supportsTextShare(data: ShareData) {
  if (typeof navigator.share !== "function") return false
  try {
    return typeof navigator.canShare !== "function" || navigator.canShare(data)
  } catch {
    return false
  }
}

export function shareImage(file: File, text?: string) {
  const image = { files: [file] }
  const withText = { ...image, text }
  return navigator.share(text && supportsTextShare(withText) ? withText : image)
}

export function canCopyPng() {
  return typeof navigator.clipboard?.write === "function" &&
    typeof ClipboardItem !== "undefined" &&
    (typeof ClipboardItem.supports !== "function" || ClipboardItem.supports("image/png"))
}

export const whatsappTextUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

export async function loadPostSharePhoto(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error("Foto indisponível")
  const blob = await response.blob()
  const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[blob.type]
  if (!extension || !blob.size) throw new Error("Formato da foto indisponível")
  return new File([blob], `redefit-publicacao.${extension}`, { type: blob.type })
}
