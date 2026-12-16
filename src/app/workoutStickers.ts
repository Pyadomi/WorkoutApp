import type { WorkoutDetails } from "./share"

export const stickerTemplates = [
  { id: "resumo", label: "Resumo", previewWidth: "75%" },
  { id: "sessao", label: "Sessão", previewWidth: "76%" },
  { id: "volume", label: "Volume", previewWidth: "82%" },
  { id: "atividade", label: "Atividade", previewWidth: "80%" },
] as const

export type StickerTemplate = typeof stickerTemplates[number]["id"]

const pngMime = "image/png"
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10]

async function encodeStickerPng(canvas: HTMLCanvasElement, template: StickerTemplate) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result?.type === pngMime) resolve(result)
      else reject(new Error("O navegador não gerou um PNG"))
    }, pngMime)
  })
  const signature = new Uint8Array(await blob.slice(0, pngSignature.length).arrayBuffer())
  if (!pngSignature.every((byte, index) => signature[index] === byte)) {
    throw new Error("Assinatura PNG inválida")
  }
  return new File([blob], `redefit-sticker-${template}.png`, { type: blob.type })
}

// Crop only empty pixels, with a small safety margin for the antialiased edges.
function cropSticker(source: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const { width, height } = source
  const { data } = ctx.getImageData(0, 0, width, height)
  let left = width, top = height, right = -1, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  }
  if (right < 0) throw new Error("Sticker vazio")
  const margin = 27
  const output = document.createElement("canvas")
  output.width = right - left + 1 + margin * 2
  output.height = bottom - top + 1 + margin * 2
  const outputCtx = output.getContext("2d", { alpha: true })
  if (!outputCtx) throw new Error("Canvas indisponível")
  outputCtx.clearRect(0, 0, output.width, output.height)
  outputCtx.drawImage(source, margin - left, margin - top)
  return output
}

export async function createWorkoutSticker(details: WorkoutDetails, template: StickerTemplate) {
  const source = document.createElement("canvas")
  source.width = 960
  source.height = 900
  const ctx = source.getContext("2d", { alpha: true })
  if (!ctx) throw new Error("Canvas indisponível")

  const theme = getComputedStyle(document.documentElement)
  const accent = theme.getPropertyValue("--color-forge-accent").trim() || "#e11d48"
  const family = `${theme.getPropertyValue("--font-sans").trim() || "sans-serif"}, Arial, sans-serif`
  try {
    await Promise.all(["700", "900", "italic 900"].map((weight) => document.fonts.load(`${weight} 24px ${family}`, details.name)))
  } catch { /* The browser uses the available fallback fonts. */ }

  ctx.clearRect(0, 0, source.width, source.height)
  ctx.scale(3, 3)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.lineJoin = "round"
  ctx.lineCap = "round"
  const draw = (text: string, y: number, size: number, { weight = "900", x = 160, width = 280 } = {}) => {
    ctx.font = `${weight} ${size}px ${family}`
    const measured = ctx.measureText(text).width
    if (measured > width) ctx.font = `${weight} ${size * width / measured}px ${family}`
    // A fine keyline keeps the glyphs legible over light photos without filling the background.
    ctx.strokeStyle = "rgba(0, 0, 0, 0.78)"
    ctx.lineWidth = 1.5
    ctx.strokeText(text, x, y, width)
    ctx.fillStyle = "#ffffff"
    ctx.fillText(text, x, y, width)
  }
  const name = (top: number, maxSize: number, text = details.name) => {
    const glyphs = Array.from(text.trim().replace(/\s+/g, " "))
    let size = maxSize
    let lines: string[] = []
    for (; size >= 1; size--) {
      ctx.font = `900 ${size}px ${family}`
      lines = []
      let line = ""
      for (const glyph of glyphs) {
        if (line && ctx.measureText(line + glyph).width > 274) {
          const space = line.lastIndexOf(" ")
          if (space > 0 && glyph !== " ") {
            lines.push(line.slice(0, space))
            line = line.slice(space + 1)
          } else {
            lines.push(line.trim())
            line = ""
          }
        }
        if (line || glyph !== " ") line += glyph
      }
      if (line.trim()) lines.push(line.trim())
      if (lines.length * size * 1.15 <= 68) break
    }
    const lineHeight = Math.max(1, size) * 1.15
    lines.forEach((line, index) => draw(line, top + (index + 0.5) * lineHeight, Math.max(1, size)))
    return top + lines.length * lineHeight
  }
  const dot = (x: number, y: number, radius: number) => {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = accent
    ctx.fill()
  }
  const line = (color: string, thickness: number, x: number, y: number, toX: number, toY: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = thickness
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(toX, toY)
    ctx.stroke()
  }
  const brand = (y: number) => draw("R E D E F I T", y, 14)
  const stats = `${details.sets}  ·  ${details.duration}`

  if (template === "resumo") {
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.75
    ctx.stroke(new Path2D("M160 19 C163 26 171 29 171 37 C171 44 166 49 160 49 C153 49 149 44 149 38 C149 33 152 31 154 28 C154 34 157 35 159 33 C162 30 159 25 160 19 Z"))
    const end = name(59, 25, details.name.toLocaleUpperCase("pt-BR"))
    draw(details.volume, end + 27, 54)
    draw(`${details.exercises}  ·  ${details.sets}`, end + 66, 20, { weight: "700" })
    draw(details.duration, end + 92, 20, { weight: "700" })
    brand(end + 123)
  } else if (template === "sessao") {
    draw("SESSÃO REGISTRADA", 27, 20)
    const end = name(42, 23)
    const y = end + 9
    ctx.strokeStyle = "#e4e4e7"
    ctx.lineWidth = 1.5
    ctx.stroke(new Path2D(`M106 ${y} H214 a21 21 0 0 1 0 42 H106 a21 21 0 0 1 0 -42 Z`))
    dot(109, y + 21, 4.5)
    draw(details.time, y + 21, 30, { weight: "italic 900", x: 170, width: 100 })
    draw(details.date, y + 63, 19, { weight: "700" })
    brand(y + 88)
  } else if (template === "volume") {
    line(accent, 3, 148, 24, 172, 24)
    draw("VOLUME TOTAL", 43, 18)
    draw(details.volume, 87, 60)
    brand(name(124, 23) + 18)
  } else {
    ctx.strokeStyle = accent
    ctx.lineWidth = 2
    ctx.stroke(new Path2D("M151 20 v15 m-5 -12 v9 m23 -12 v15 m5 -12 v9 m-23 -4 h18"))
    const end = name(48, 32)
    draw(stats, end + 15, 21, { weight: "700" })
    line(accent, 2, 136, end + 36, 184, end + 36)
    brand(end + 55)
  }

  // No background is ever painted. Save, clipboard and native share reuse this file.
  return encodeStickerPng(cropSticker(source, ctx), template)
}
