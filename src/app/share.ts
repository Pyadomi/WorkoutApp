import type { Post, Session } from "./types"
import { sessionDate, workoutSessionMetrics } from "./workoutAnalytics"

export const storyTemplates = [
  { id: "summary", label: "Resumo do treino" },
  { id: "record", label: "Registro da sessão" },
] as const

export type StoryTemplate = typeof storyTemplates[number]["id"]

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

type WorkoutDetails = ReturnType<typeof workoutShareDetails>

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

export async function createWorkoutStory(details: WorkoutDetails, template: StoryTemplate) {
  const canvas = document.createElement("canvas")
  canvas.width = 1080
  canvas.height = 1920
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Canvas indisponível")

  const theme = getComputedStyle(document.documentElement)
  const background = theme.getPropertyValue("--color-forge-bg").trim() || "#09090b"
  const surface = theme.getPropertyValue("--color-forge-card").trim() || "#18181c"
  const border = theme.getPropertyValue("--color-forge-border").trim() || "#27272d"
  const accent = theme.getPropertyValue("--color-forge-accent").trim() || "#e11d48"
  const family = `${theme.getPropertyValue("--font-sans").trim() || "sans-serif"}, Arial, sans-serif`
  try {
    await Promise.all([700, 900].map((weight) => document.fonts.load(`${weight} 24px ${family}`, details.name)))
  } catch { /* Canvas uses the available fallback fonts. */ }

  ctx.scale(3, 3)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  const box = (x: number, y: number, width: number, height: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, width, height)
  }
  const draw = (text: string, y: number, size: number, color = "#ffffff", weight = 900, x = 180, width = 272) => {
    ctx.fillStyle = color
    ctx.font = `${weight} ${size}px ${family}`
    const measured = ctx.measureText(text).width
    if (measured > width) ctx.font = `${weight} ${size * width / measured}px ${family}`
    ctx.fillText(text, x, y, width)
  }
  const name = (center: number) => {
    const glyphs = Array.from(details.name.trim().replace(/\s+/g, " "))
    let size = 34
    let lines: string[] = []
    for (; size >= 1; size--) {
      ctx.font = `900 ${size}px ${family}`
      lines = []
      let line = ""
      for (const glyph of glyphs) {
        if (line && ctx.measureText(line + glyph).width > 272) {
          // Prefer whole words, but wrap a long unbroken name if necessary.
          const space = line.lastIndexOf(" ")
          if (space > 0 && glyph !== " ") {
            lines.push(line.slice(0, space))
            line = line.slice(space + 1)
          } else {
            lines.push(line)
            line = ""
          }
        }
        if (line || glyph !== " ") line += glyph
      }
      if (line) lines.push(line.trim())
      if (lines.length * size * 1.18 <= 110) break
    }
    lines.forEach((line, index) => draw(line, center + (index - (lines.length - 1) / 2) * size * 1.18, Math.max(1, size)))
  }
  const secondary = "#d4d4d8"

  box(0, 0, 360, 640, background)
  box(21, 58, 318, 524, border)
  box(22, 59, 316, 522, template === "summary" ? surface : background)
  box(164, 89, 32, 4, accent)
  draw("R E D E F I T", 115, 17)
  if (template === "summary") {
    draw("RESUMO DO TREINO", 157, 14, secondary, 700)
    name(223)
    box(44, 287, 272, 118, background)
    draw("VOLUME TOTAL", 316, 14, secondary, 700)
    draw(details.volume, 363, 50, "#ffffff", 900, 180, 244)
    draw(details.exercises, 441, 19, "#ffffff", 900, 108, 122)
    draw(details.sets, 441, 19, "#ffffff", 900, 252, 122)
    box(179, 430, 2, 22, accent)
    draw(`${details.duration}  ·  ${details.date}`, 507, 17, secondary, 700)
  } else {
    box(152, 151, 56, 56, surface)
    ctx.strokeStyle = accent
    ctx.lineWidth = 4
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.beginPath()
    ctx.moveTo(169, 179)
    ctx.lineTo(177, 187)
    ctx.lineTo(192, 170)
    ctx.stroke()
    draw("SESSÃO REGISTRADA", 235, 18)
    name(309)
    box(44, 378, 272, 1, border)
    draw(details.time, 414, 36)
    draw(`${details.sets}  ·  ${details.duration}`, 459, 18, secondary, 700)
    draw(details.date, 507, 16, secondary, 700)
  }
  return new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error("Não foi possível gerar o PNG"))
      resolve(new File([blob], `redefit-${template === "summary" ? "resumo" : "sessao"}.png`, { type: "image/png" }))
    }, "image/png")
  })
}
