import { useRef, useState } from "react"
import type { ChangeEvent, KeyboardEvent, MouseEvent } from "react"
import { toast } from "sonner"
import {
  createPostComment,
  deletePost,
  deletePostComment,
  sharePost,
  togglePostLike,
  updatePost,
} from "../social"
import { Post, User } from "../types"
import { Icons } from "./Icons"
import { ProfileAvatar } from "./ProfileAvatar"

interface PostCardProps {
  post: Post
  currentUser: User
  onPostUpdated: (post: Post) => void
  onDeleted: (postId: string) => void
  onOpen?: () => void
  onOpenAuthor?: () => void
  feed?: boolean
}

export function PostCard({
  post,
  currentUser,
  onPostUpdated,
  onDeleted,
  onOpen,
  onOpenAuthor,
  feed = false,
}: PostCardProps) {
  const [comment, setComment] = useState("")
  const [busy, setBusy] = useState(false)
  const deletingComment = useRef(false)
  const commentInput = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState(false)
  const [editCaption, setEditCaption] = useState(post.caption || "")
  const [editPhoto, setEditPhoto] = useState<File | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [failedPhoto, setFailedPhoto] = useState("")
  const isOwner = post.user_id === currentUser.id
  const timestamp = post.created_at ? new Date(post.created_at) : null
  const minutes = timestamp ? Math.floor((Date.now() - timestamp.getTime()) / 60000) : NaN
  const time = !Number.isFinite(minutes) ? post.date : minutes < 1 ? "Agora" : minutes < 60 ? `${minutes} min` : minutes < 1440 ? `${Math.floor(minutes / 60)} h` : timestamp!.toLocaleDateString("pt-BR")

  const openFromCard = (
    event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>,
  ) => {
    if (!onOpen) return
    if (
      "target" in event &&
      (event.target as HTMLElement).closest(
        "button, input, textarea, select, label, a",
      )
    ) {
      return
    }
    if ("key" in event && event.key !== "Enter" && event.key !== " ") return
    onOpen()
  }

  const handleLike = async () => {
    if (busy) return
    setBusy(true)
    try {
      onPostUpdated(await togglePostLike(post, currentUser.id))
    } catch (error) {
      console.error("Error toggling like:", error)
      toast.error("Não foi possível atualizar a curtida")
    } finally {
      setBusy(false)
    }
  }

  const handleComment = async () => {
    const text = comment.trim()
    if (!text || busy) return
    setBusy(true)
    try {
      onPostUpdated(
        await createPostComment(post, currentUser.id, currentUser.name, text),
      )
      setComment("")
      toast.success("Comentário publicado")
    } catch (error) {
      console.error("Error adding comment:", error)
      toast.error("Não foi possível publicar o comentário")
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteComment = async (item: Post["comments"][number]) => {
    if (busy || deletingComment.current || item.author !== currentUser.id) return
    if (!window.confirm("Excluir este comentário? Esta ação não pode ser desfeita.")) return
    deletingComment.current = true
    setBusy(true)
    try {
      onPostUpdated(await deletePostComment(post, item.id, currentUser.id))
      toast.success("Comentário excluído")
      commentInput.current?.focus()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir o comentário. Tente novamente.")
    } finally {
      deletingComment.current = false
      setBusy(false)
    }
  }

  const handleShare = async () => {
    if (busy) return
    setBusy(true)
    try {
      const result = await sharePost(post)
      if (result === "copied") toast.success("Link da publicação copiado")
      else toast.success("Link enviado para compartilhamento")
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error sharing post:", error)
        toast.error("Não foi possível compartilhar a publicação")
      }
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (
      busy || !isOwner ||
      !window.confirm(
        "Excluir esta publicação? Curtidas e comentários também serão removidos.",
      )
    ) {
      return
    }
    setBusy(true)
    try {
      await deletePost(post, currentUser.id)
      onDeleted(post.id)
      toast.success("Publicação excluída")
    } catch (error) {
      console.error("Error deleting post:", error)
      toast.error("Não foi possível excluir a publicação")
    } finally {
      setBusy(false)
    }
  }

  const handleEditPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null
    event.target.value = ""
    if (!file) return
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      toast.error("Use uma imagem JPG, PNG ou WebP de até 5 MB")
      return
    }
    setEditPhoto(file)
    setRemovePhoto(false)
  }

  const handleEdit = async () => {
    if (!isOwner || busy) return
    setBusy(true)
    try {
      const updated = await updatePost(
        post,
        currentUser.id,
        editCaption,
        editPhoto,
        removePhoto,
      )
      onPostUpdated(updated)
      setEditing(false)
      setEditPhoto(null)
      setRemovePhoto(false)
      toast.success(editPhoto ? "Publicação atualizada com a nova foto" : removePhoto ? "Foto removida da publicação" : "Publicação atualizada")
    } catch (error: any) {
      console.error("Error updating post:", error)
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a publicação")
    } finally {
      setBusy(false)
    }
  }

  return (
    <article
      aria-busy={busy}
      onClick={openFromCard}
      onKeyDown={openFromCard}
      tabIndex={onOpen ? 0 : undefined}
      className={`${feed ? "bg-forge-bg px-4 py-3" : "rounded-3xl border border-forge-border bg-forge-card p-4"} ${
        onOpen
          ? "cursor-pointer transition hover:border-zinc-800 focus:outline-none focus:ring-1 focus:ring-[#22a05e]/60"
          : ""
      }`}
    >
      {busy && <p role="status" className="mb-2 text-sm text-zinc-400">Aguarde…</p>}
      <div className="mb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenAuthor}
          disabled={!onOpenAuthor}
          className="flex min-h-11 min-w-0 items-center gap-2.5 text-left disabled:cursor-default"
        >
          <ProfileAvatar profile={{ name: post.user_name, avatar: post.user_avatar }} />
          <div className="min-w-0">
            <h4 className="break-words text-sm font-bold text-white">
              {post.user_name} <span className="font-medium text-forge-muted">· {time}</span>
            </h4>
            <span className="block break-words text-sm text-forge-muted">
              {post.workout_name}
            </span>
          </div>
        </button>
        <div className="flex shrink-0 items-center">
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditCaption(post.caption || "")
                  setEditing((value) => !value)
                  setEditPhoto(null)
                  setRemovePhoto(false)
                }}
                disabled={busy}
                aria-label="Editar publicação"
                className="grid size-11 place-items-center rounded-full text-forge-muted hover:bg-forge-pill hover:text-white disabled:opacity-50"
              >
                <Icons.Pencil />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                aria-label="Excluir publicação"
                className="grid size-11 place-items-center rounded-full text-forge-muted hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
              >
                <Icons.Trash />
              </button>
            </>
          )}
        </div>
      </div>

      {editing && (
        <div className="mb-3 space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
          <label className="block">
            <span className="mb-1 block text-[9px] font-mono uppercase text-zinc-500">
              Legenda
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={editCaption}
              onChange={(event) => setEditCaption(event.target.value)}
              className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-white outline-none focus:border-[#22a05e]"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 px-3 py-2.5 text-xs text-zinc-300">
            <Icons.Camera />
            {editPhoto ? editPhoto.name : "Substituir foto"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleEditPhoto}
            />
          </label>
          {post.photo && !editPhoto && (
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              <input
                type="checkbox"
                checked={removePhoto}
                onChange={(event) => setRemovePhoto(event.target.checked)}
                className="accent-[#22a05e]"
              />
              Remover foto atual
            </label>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={busy}
              className="flex-1 rounded-xl bg-zinc-800 py-2.5 text-[10px] font-bold text-zinc-300"
            >
              CANCELAR
            </button>
            <button
              type="button"
              onClick={handleEdit}
              disabled={busy}
              className="flex-1 rounded-xl bg-[#22a05e] py-2.5 text-[10px] font-black text-black disabled:opacity-50"
            >
              {busy ? "SALVANDO..." : "SALVAR"}
            </button>
          </div>
        </div>
      )}

      {post.caption && <p className="mb-1 break-words text-sm font-medium leading-relaxed text-white">{post.caption}</p>}
      <p className="mb-3 text-sm text-forge-muted">{post.user_tag}</p>
      {post.photo && (
        <button
          type="button"
          onClick={onOpen}
          disabled={!onOpen}
          className="block aspect-[4/4.2] w-full overflow-hidden rounded-2xl border border-forge-border bg-forge-surface disabled:cursor-default"
        >
          {failedPhoto === post.photo ? <span className="grid h-full place-items-center text-sm text-forge-muted">Foto indisponível</span> : <img
            src={post.photo}
            alt="Registro do treino"
            loading="lazy"
            onError={() => setFailedPhoto(post.photo!)}
            className="h-full w-full object-cover"
          />}
        </button>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleLike}
          disabled={busy}
          className={`flex min-h-11 min-w-11 items-center gap-1.5 rounded-lg disabled:opacity-50 ${post.has_liked ? "text-rose-400" : "text-zinc-300"}`}
          aria-label={post.has_liked ? "Remover curtida" : "Curtir"}
          aria-pressed={post.has_liked}
        >
          <Icons.Heart filled={post.has_liked} />
          <span className="text-sm font-bold">
            {post.likes}
          </span>
        </button>
        <button type="button" aria-label={`Comentários: ${post.comments?.length || 0}`} onClick={onOpen ?? (() => commentInput.current?.focus())} className="flex min-h-11 min-w-11 items-center gap-1.5 rounded-lg text-zinc-300">
          <Icons.MessageCircle />
          <span className="text-sm font-bold">
            {post.comments?.length || 0}
          </span>
        </button>
        <button
          type="button"
          onClick={handleShare}
          disabled={busy}
          className="grid size-11 place-items-center rounded-full text-forge-muted hover:text-white"
          aria-label="Compartilhar publicação"
        >
          <Icons.Share2 />
        </button>
        {onOpen && <button type="button" onClick={onOpen} className="ml-auto min-h-11 rounded-lg text-sm font-extrabold text-rose-400">Ver treino</button>}
      </div>

      {!feed && post.comments?.length > 0 && (
        <div className="mt-3 space-y-2">
          {post.comments.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2">
              <p className="min-w-0 break-words text-sm text-zinc-400">
                <span className="font-bold text-zinc-200">{item.author_name}</span>{" "}
                {item.text}
              </p>
              {item.author === currentUser.id && (
                <button
                  type="button"
                  aria-label={`Excluir comentário: ${item.text}`}
                  disabled={busy}
                  onClick={() => handleDeleteComment(item)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-900 hover:text-red-400 focus-visible:outline-2 focus-visible:outline-[#58c98b] disabled:opacity-50"
                >
                  <span aria-hidden="true"><Icons.Trash /></span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {!feed && <div className="mt-3 flex gap-2">
        <input
          ref={commentInput}
          aria-label="Escreva um comentário"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") handleComment()
          }}
          maxLength={500}
          placeholder="Escreva um comentário"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-base text-white focus-visible:outline-[#58c98b]"
        />
        <button
          type="button"
          onClick={handleComment}
          disabled={!comment.trim() || busy}
          className="min-h-11 rounded-full bg-forge-accent px-3 text-sm font-bold text-white disabled:opacity-50"
        >
          Enviar
        </button>
      </div>}
    </article>
  )
}
