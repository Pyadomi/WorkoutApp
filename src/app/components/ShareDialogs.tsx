import { useEffect, useMemo, useRef, useState } from "react"
import { Check, Copy, Download, Instagram, MessageCircle, Share2 } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import type { Post, Session } from "../types"
import {
  canCopyPng, loadPostSharePhoto, postShareText, shareImage,
  supportsFileShare, supportsTextShare, whatsappTextUrl,
  workoutShareDetails, workoutShareText,
} from "../share"
import { createWorkoutSticker, stickerTemplates } from "../workoutStickers"
import type { StickerTemplate } from "../workoutStickers"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog"

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400"
const action = `flex min-h-11 items-center justify-center gap-2 rounded-full border border-forge-border bg-forge-surface px-3 py-2 text-center text-sm font-bold text-white hover:bg-forge-pill disabled:opacity-60 ${focus}`
const primary = `${action} border-forge-accent bg-forge-accent hover:bg-[#be123c]`
const dialog = "gap-3 shadow-none [&>button]:focus-visible:outline-2 [&>button]:focus-visible:outline-rose-400"

type Downloadable = { file: File; url: string }

function useShareAction() {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const run = async (task: () => Promise<void>, failure: string, success = "") => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setMessage("")
    try {
      await task()
      setMessage(success)
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setMessage(failure)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { run, busy, message, setMessage }
}

function StickerAction({ icon: Icon, label, emphasis, ...props }: {
  icon: LucideIcon
  label: string
  emphasis?: boolean
} & ({ href: string; download: string } | { onClick: () => void; disabled: boolean })) {
  const style = `group flex min-h-11 min-w-0 flex-col items-center gap-1.5 rounded-xl px-0.5 py-1 text-center text-sm leading-tight font-bold disabled:opacity-60 ${focus}`
  const content = <>
    <span className={`grid size-11 place-items-center rounded-full border ${emphasis ? "border-forge-accent bg-forge-accent text-white group-hover:bg-[#be123c]" : "border-forge-border bg-forge-pill text-white group-hover:bg-forge-surface"}`}>
      <Icon size={19} aria-hidden="true" />
    </span>
    {label}
  </>
  return "href" in props
    ? <a {...props} className={style}>{content}</a>
    : <button {...props} className={style} type="button">{content}</button>
}

export function WorkoutShareDialog({ session, onClose, onReturnFocus }: {
  session: Session
  onClose: () => void
  onReturnFocus: () => void
}) {
  const details = useMemo(() => workoutShareDetails(session), [session])
  const text = workoutShareText(details)
  const [template, setTemplate] = useState<StickerTemplate>("resumo")
  const [stickers, setStickers] = useState<Partial<Record<StickerTemplate, Downloadable | "error">>>({})
  const [attempt, setAttempt] = useState(0)
  const { run, busy, message, setMessage } = useShareAction()

  useEffect(() => {
    let active = true
    const urls: string[] = []
    setStickers({})
    for (const { id } of stickerTemplates) {
      void createWorkoutSticker(details, id).then((file) => {
        if (!active) return
        const url = URL.createObjectURL(file)
        urls.push(url)
        setStickers((current) => ({ ...current, [id]: { file, url } }))
      }).catch(() => {
        if (active) setStickers((current) => ({ ...current, [id]: "error" }))
      })
    }
    return () => {
      active = false
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [details, attempt])

  const sticker = stickers[template]
  const ready = sticker && sticker !== "error" ? sticker : undefined
  const fileShare = ready && supportsFileShare(ready.file)
  const canCopy = canCopyPng()
  const shareFailure = "O menu não conseguiu receber o PNG. Tente copiar ou salvar o arquivo."
  const stickerDescription: Record<StickerTemplate, string> = {
    resumo: `${details.name}, ${details.volume} de volume, ${details.exercises}, ${details.sets}, ${details.duration}`,
    sessao: `Sessão registrada: ${details.name}, ${details.time}, ${details.date}`,
    volume: `${details.volume} de volume total, ${details.name}`,
    atividade: `${details.name}, ${details.sets}, ${details.duration}`,
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className={`${dialog} max-h-[calc(100dvh-1.5rem)] max-w-[25rem] gap-4 border-2 bg-forge-bg px-3 pt-4 pb-3 sm:px-5 [&>button:last-child]:top-2.5 [&>button:last-child]:right-auto [&>button:last-child]:left-2 [&>button:last-child]:bg-transparent [&>button:last-child]:hover:bg-forge-pill [&>[data-slot=dialog-title]]:pr-0`} onCloseAutoFocus={(event) => {
        event.preventDefault()
        onReturnFocus()
      }}>
        <DialogTitle className="min-h-8 self-center py-1 pl-10 text-center text-sm font-black tracking-wide uppercase">Stickers PNG transparentes</DialogTitle>
        <DialogDescription className="-mt-3 text-center text-zinc-300">Treino salvo. Escolha seu sticker.</DialogDescription>
        <div role="group" aria-label="Modelos de sticker" className="grid grid-cols-2 gap-2.5">
          {stickerTemplates.map(({ id, label, previewWidth }) => {
            const preview = stickers[id]
            const selected = template === id
            return (
              <button key={id} type="button" aria-pressed={selected} aria-label={label} onClick={() => {
                setTemplate(id)
                setMessage("")
              }} className={`relative grid h-[clamp(7.5rem,23dvh,12rem)] min-w-0 grid-rows-[1fr_auto] overflow-hidden rounded-2xl border bg-forge-surface text-sm font-bold ${selected ? "border-white ring-1 ring-white ring-inset" : "border-forge-border hover:border-zinc-400"} ${focus}`}>
                <span className="grid min-h-0 place-items-center bg-[repeating-conic-gradient(#252529_0%_25%,#19191d_0%_50%)] bg-size-[16px_16px] px-1 py-2">
                  {preview && preview !== "error" ? (
                    <img src={preview.url} alt="" draggable={false} style={{ width: previewWidth }} className="pointer-events-none h-full min-h-0 max-h-[90%] object-contain" onError={() => {
                      setStickers((current) => current[id] === preview ? { ...current, [id]: "error" } : current)
                    }} />
                  ) : <span className="rounded-md bg-forge-bg px-2 py-1 text-zinc-200">{preview === "error" ? "Indisponível" : "Preparando…"}</span>}
                </span>
                <span className="border-t border-forge-border py-1.5 text-zinc-100">{label}</span>
                {selected && <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-white text-forge-bg">
                  <Check size={14} strokeWidth={3} aria-hidden="true" />
                </span>}
              </button>
            )
          })}
        </div>
        <p role="status" className="sr-only">{ready ? stickerDescription[template] : "Sticker selecionado sem prévia."}</p>
        <div className="grid gap-1.5 border-t border-forge-border pt-2">
          {ready ? <>
            <div className="grid auto-cols-fr grid-flow-col gap-1" role="group" aria-label="Ações para o sticker">
              {fileShare && <StickerAction icon={Instagram} label="Instagram" emphasis disabled={busy} onClick={() => void run(
                () => shareImage(ready.file), shareFailure,
              )} />}
              <StickerAction icon={Download} label="Salvar PNG" href={ready.url} download={ready.file.name} />
              {canCopy && <StickerAction icon={Copy} label="Copiar PNG" disabled={busy} onClick={() => void run(
                () => navigator.clipboard.write([new ClipboardItem({ "image/png": ready.file })]),
                "Não foi possível copiar o PNG. Use Salvar PNG.",
                "PNG copiado. Se o Instagram aceitar colar imagens, cole-o sobre a foto ou o vídeo do Story.",
              )} />}
              {fileShare && <StickerAction icon={Share2} label="Mais" disabled={busy} onClick={() => void run(
                () => shareImage(ready.file), shareFailure,
              )} />}
            </div>
            <p className="text-center text-sm text-zinc-300">
              {fileShare
                ? "Escolha Instagram ou outro app no menu do dispositivo. O destino pode importar o PNG como foto, não como sticker."
                : "O envio de imagens pelo menu do dispositivo não está disponível neste navegador."}
            </p>
            {canCopy && <p className="text-center text-sm text-zinc-300">Para sobrepor sem baixar, tente copiar e colar no Story.</p>}
          </> : sticker === "error" ? (
            <button className={action} type="button" onClick={() => setAttempt((value) => value + 1)}>Gerar stickers novamente</button>
          ) : <p className="text-center text-sm text-zinc-300">Preparando o PNG selecionado…</p>}
          <p role="status" className="text-center text-sm text-zinc-200 empty:hidden">{message}</p>
          <a className={`mx-auto flex min-h-11 items-center justify-center gap-2 rounded-full px-2 text-center text-sm font-bold text-zinc-200 hover:text-white ${focus}`} href={whatsappTextUrl(text)} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={16} className="shrink-0" aria-hidden="true" /> Enviar resumo no WhatsApp
          </a>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function PostShareDialog({ post, onReturnFocus }: { post: Post; onReturnFocus: () => void }) {
  const [photoResult, setPhotoResult] = useState<{ source: string; data: Downloadable | null }>()
  const [showText, setShowText] = useState(false)
  const text = postShareText(post)
  const data = { title: "Publicação no Redefit", text }
  const { run, busy, message } = useShareAction()

  useEffect(() => {
    if (!post.photo) return
    const source = post.photo
    const controller = new AbortController()
    let url: string | undefined
    void loadPostSharePhoto(source, controller.signal).then((file) => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(file)
      setPhotoResult({ source, data: { file, url } })
    }).catch(() => {
      if (!controller.signal.aborted) setPhotoResult({ source, data: null })
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [post.photo])

  const photo = photoResult?.source === post.photo ? photoResult?.data : undefined
  const fileShare = photo && supportsFileShare(photo.file)
  const textShare = supportsTextShare(data)
  const canCopyText = typeof navigator.clipboard?.writeText === "function"
  return (
    <DialogContent className={dialog} onCloseAutoFocus={(event) => {
      event.preventDefault()
      onReturnFocus()
    }}>
      <DialogTitle>Compartilhar publicação</DialogTitle>
      <DialogDescription>Envie esta publicação para fora do Redefit sem criar outra no feed.</DialogDescription>
      <div className="flex min-w-0 gap-3 rounded-2xl border border-forge-border bg-forge-surface p-3">
        {photo && <img src={photo.url} alt="" className="size-16 shrink-0 rounded-lg object-cover" onError={() => {
          setPhotoResult((current) => current?.data === photo ? { source: current.source, data: null } : current)
        }} />}
        <div className="min-w-0">
          <p className="break-words text-sm font-bold">{post.user_name}</p>
          <p className="break-words text-sm text-forge-muted">{post.workout_name}</p>
          {post.caption && <p className="mt-1 line-clamp-3 break-words text-sm text-zinc-200">{post.caption}</p>}
        </div>
      </div>
      {post.photo && photo === undefined && <p role="status" className="text-sm text-forge-muted">Preparando a foto…</p>}
      {post.photo && photo === null && <p role="status" className="text-sm text-forge-muted">Foto indisponível para envio. O texto ainda pode ser compartilhado.</p>}
      <div className="grid gap-2">
        {photo && fileShare ? <button className={primary} type="button" disabled={busy} onClick={() => void run(
          () => shareImage(photo.file, text), "Não foi possível enviar a foto. Salve-a para anexar manualmente.",
        )}><Share2 size={17} aria-hidden="true" /> Enviar foto pelo menu do dispositivo</button> :
          textShare && <button className={primary} type="button" disabled={busy} onClick={() => void run(
            () => navigator.share(data), "Não foi possível abrir o menu. Use o WhatsApp ou copie o texto.",
          )}><Share2 size={17} aria-hidden="true" /> Compartilhar texto</button>}
        <a className={action} href={whatsappTextUrl(text)} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={17} aria-hidden="true" /> Enviar texto no WhatsApp
        </a>
        <div className={`grid gap-2 ${photo ? "grid-cols-2" : ""}`}>
          <button className={action} type="button" disabled={busy} onClick={() => {
            if (!canCopyText) return setShowText(true)
            void run(async () => {
              try {
                await navigator.clipboard.writeText(text)
              } catch (error) {
                setShowText(true)
                throw error
              }
            }, "Selecione e copie o texto manualmente.", "Texto copiado.")
          }}><Copy size={17} aria-hidden="true" /> {canCopyText ? "Copiar texto" : "Ver texto"}</button>
          {photo && <a className={action} href={photo.url} download={photo.file.name}><Download size={17} aria-hidden="true" /> Salvar foto</a>}
        </div>
      </div>
      {showText && <textarea aria-label="Texto da publicação para copiar" readOnly value={text} rows={4} onFocus={(event) => event.currentTarget.select()} className={`w-full rounded-xl border border-forge-border bg-forge-surface p-2 text-sm ${focus}`} />}
      <p role="status" className="text-sm text-zinc-200 empty:hidden">{message}</p>
    </DialogContent>
  )
}
