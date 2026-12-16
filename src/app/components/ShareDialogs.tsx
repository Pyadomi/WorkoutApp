import { useEffect, useMemo, useRef, useState } from "react"
import { Copy, Download, Instagram, MessageCircle, Share2 } from "lucide-react"
import type { Post, Session } from "../types"
import {
  canCopyPng, createWorkoutStory, loadPostSharePhoto, postShareText, shareImage,
  storyTemplates, supportsFileShare, supportsTextShare, whatsappTextUrl,
  workoutShareDetails, workoutShareText,
} from "../share"
import type { StoryTemplate } from "../share"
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

export function WorkoutShareDialog({ session, onClose, onReturnFocus }: {
  session: Session
  onClose: () => void
  onReturnFocus: () => void
}) {
  const details = useMemo(() => workoutShareDetails(session), [session])
  const text = workoutShareText(details)
  const [template, setTemplate] = useState<StoryTemplate>("summary")
  const [cards, setCards] = useState<Partial<Record<StoryTemplate, Downloadable | "error">>>({})
  const [attempt, setAttempt] = useState(0)
  const { run, busy, message, setMessage } = useShareAction()

  useEffect(() => {
    let active = true
    const urls: string[] = []
    setCards({})
    for (const { id } of storyTemplates) {
      void createWorkoutStory(details, id).then((file) => {
        if (!active) return
        const url = URL.createObjectURL(file)
        urls.push(url)
        setCards((current) => ({ ...current, [id]: { file, url } }))
      }).catch(() => {
        if (active) setCards((current) => ({ ...current, [id]: "error" }))
      })
    }
    return () => {
      active = false
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [details, attempt])

  const card = cards[template]
  const fileShare = Boolean(card && card !== "error" && supportsFileShare(card.file))
  const shareFailure = "Não foi possível enviar o PNG. Salve a imagem ou copie-a para compartilhar manualmente."

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className={dialog} onCloseAutoFocus={(event) => {
        event.preventDefault()
        onReturnFocus()
      }}>
        <DialogTitle>Compartilhar treino</DialogTitle>
        <DialogDescription>Treino salvo. Escolha um modelo para compartilhar.</DialogDescription>
        <div role="group" aria-label="Modelo do card" className="grid grid-cols-2 gap-2">
          {storyTemplates.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={template === id} onClick={() => {
              setTemplate(id)
              setMessage("")
            }} className={`${action} rounded-xl ${template === id ? "border-rose-400 bg-forge-pill" : "text-zinc-300"}`}>
              {label}
            </button>
          ))}
        </div>
        <figure className="mx-auto w-[min(100%,10.5rem,34dvh)]">
          {card && card !== "error" ? (
            <img src={card.url} alt={text} width={1080} height={1920} className="h-auto w-full rounded-xl border border-forge-border" onError={() => {
              setCards((current) => current[template] === card ? { ...current, [template]: "error" } : current)
            }} />
          ) : (
            <div role="status" className="grid aspect-[9/16] place-content-center gap-2 rounded-xl border border-forge-border bg-forge-bg p-2 text-center text-sm">
              {card === "error" ? <>
                Não foi possível gerar a imagem.
                <button className={action} type="button" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</button>
              </> : "Preparando PNG…"}
            </div>
          )}
        </figure>
        {card && card !== "error" && <>
          <div className="grid grid-cols-2 gap-2">
            {fileShare && <>
              <button type="button" aria-label="Compartilhar no Instagram pelo menu do dispositivo" className={primary} disabled={busy} onClick={() => void run(() => shareImage(card.file), shareFailure)}>
                <Instagram size={17} aria-hidden="true" className="shrink-0" /> Instagram
              </button>
              <button type="button" className={action} disabled={busy} onClick={() => void run(() => shareImage(card.file, text), shareFailure)}>
                <Share2 size={17} aria-hidden="true" className="shrink-0" /> Outros apps
              </button>
            </>}
            <a href={card.url} download={card.file.name} className={`${action} ${!fileShare && !canCopyPng() ? "col-span-2" : ""}`}>
              <Download size={17} aria-hidden="true" className="shrink-0" /> Salvar PNG
            </a>
            {canCopyPng() && <button type="button" className={action} disabled={busy} onClick={() => void run(
              () => navigator.clipboard.write([new ClipboardItem({ "image/png": card.file })]),
              "Não foi possível copiar a imagem. Use Salvar PNG.",
              "Imagem copiada.",
            )}>
              <Copy size={17} aria-hidden="true" className="shrink-0" /> Copiar PNG
            </button>}
          </div>
          <p className="text-sm text-forge-muted">
            {fileShare
              ? "Escolha Instagram Stories ou WhatsApp no menu do dispositivo, se disponível. Se Stories não aparecer, salve o PNG."
              : "Este navegador não compartilha imagens pelo menu do dispositivo. Salve o PNG para anexá-lo manualmente."}
          </p>
        </>}
        {(!fileShare || message === shareFailure) && <a className={action} href={whatsappTextUrl(text)} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={17} aria-hidden="true" /> Enviar resumo no WhatsApp
        </a>}
        <p role="status" className="text-sm text-zinc-200 empty:hidden">{message}</p>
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
