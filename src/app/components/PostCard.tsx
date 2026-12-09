import { useState } from "react"
import type { KeyboardEvent, MouseEvent } from "react"
import { toast } from "sonner"
import {
  createPostComment,
  deletePost,
  sharePost,
  togglePostLike,
} from "../social"
import { Post, User } from "../types"
import { Icons } from "./Icons"

interface PostCardProps {
  post: Post
  currentUser: User
  onPostUpdated: (post: Post) => void
  onDeleted: (postId: string) => void
  onOpen?: () => void
  onOpenAuthor?: () => void
}

export function PostCard({
  post,
  currentUser,
  onPostUpdated,
  onDeleted,
  onOpen,
  onOpenAuthor,
}: PostCardProps) {
  const [comment, setComment] = useState("")
  const [busy, setBusy] = useState(false)
  const isOwner = post.user_id === currentUser.id

  const openFromCard = (
    event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>,
  ) => {
    if (!onOpen) return
    if (
      "target" in event &&
      (event.target as HTMLElement).closest("button, input, a")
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
    } catch (error) {
      console.error("Error adding comment:", error)
      toast.error("Não foi possível publicar o comentário")
    } finally {
      setBusy(false)
    }
  }

  const handleShare = async () => {
    try {
      const result = await sharePost(post)
      if (result === "copied") toast.success("Link da publicação copiado")
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error sharing post:", error)
        toast.error("Não foi possível compartilhar a publicação")
      }
    }
  }

  const handleDelete = async () => {
    if (
      !isOwner ||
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

  return (
    <article
      onClick={openFromCard}
      onKeyDown={openFromCard}
      tabIndex={onOpen ? 0 : undefined}
      className={`rounded-2xl border border-zinc-900 bg-zinc-950 p-4 ${
        onOpen
          ? "cursor-pointer transition hover:border-zinc-800 focus:outline-none focus:ring-1 focus:ring-[#22a05e]/60"
          : ""
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenAuthor}
          disabled={!onOpenAuthor}
          className="flex min-w-0 items-center gap-2.5 text-left disabled:cursor-default"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-zinc-800 bg-zinc-900 text-xs font-bold text-[#22a05e]">
            {post.user_avatar ? (
              <img
                src={post.user_avatar}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              post.user_name.charAt(0).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-xs font-bold text-white">
              {post.user_name}
            </h4>
            <span className="block truncate font-mono text-[9px] text-zinc-500">
              {post.user_tag} • {post.date}
            </span>
          </div>
        </button>
        <div className="flex items-center gap-2">
          <span className="max-w-28 truncate rounded border border-[#22a05e]/10 bg-[#22a05e]/5 px-2 py-1 font-mono text-[9px] font-bold text-[#22a05e]">
            {post.workout_name}
          </span>
          {isOwner && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={busy}
              aria-label="Excluir publicação"
              className="rounded-lg p-1.5 text-zinc-600 transition hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
            >
              <Icons.Trash />
            </button>
          )}
        </div>
      </div>

      {post.photo && (
        <button
          type="button"
          onClick={onOpen}
          disabled={!onOpen}
          className="mb-3 block w-full overflow-hidden rounded-xl border border-zinc-900 bg-zinc-900 disabled:cursor-default"
        >
          <img
            src={post.photo}
            alt="Registro do treino"
            className="max-h-96 w-full object-cover"
          />
        </button>
      )}

      {post.caption && (
        <button
          type="button"
          onClick={onOpen}
          disabled={!onOpen}
          className="mb-3 block w-full text-left text-xs leading-relaxed text-zinc-300 disabled:cursor-default"
        >
          {post.caption}
        </button>
      )}

      <div className="flex items-center gap-4 border-t border-zinc-900/60 pt-3">
        <button
          type="button"
          onClick={handleLike}
          disabled={busy}
          className="flex items-center gap-1.5 disabled:opacity-50"
          aria-label={post.has_liked ? "Remover curtida" : "Curtir"}
        >
          <Icons.Heart filled={post.has_liked} />
          <span className="font-mono text-[11px] font-bold text-zinc-400">
            {post.likes}
          </span>
        </button>
        <div className="flex items-center gap-1.5">
          <Icons.MessageCircle />
          <span className="font-mono text-[11px] font-bold text-zinc-400">
            {post.comments?.length || 0}
          </span>
        </div>
        <button
          type="button"
          onClick={handleShare}
          className="ml-auto flex items-center gap-1.5 text-zinc-400 transition hover:text-[#22a05e]"
          aria-label="Compartilhar publicação"
        >
          <Icons.Share2 />
          <span className="font-mono text-[9px] font-bold">COMPARTILHAR</span>
        </button>
      </div>

      {post.comments?.length > 0 && (
        <div className="mt-3 space-y-2">
          {post.comments.map((item) => (
            <p key={item.id} className="text-[11px] text-zinc-400">
              <span className="font-bold text-zinc-200">
                {item.author_name}
              </span>{" "}
              {item.text}
            </p>
          ))}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <input
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") handleComment()
          }}
          maxLength={500}
          placeholder="Escreva um comentário"
          className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-[#22a05e] focus:outline-none"
        />
        <button
          type="button"
          onClick={handleComment}
          disabled={!comment.trim() || busy}
          className="rounded-lg bg-[#22a05e] px-3 text-[10px] font-black uppercase text-black disabled:opacity-40"
        >
          Enviar
        </button>
      </div>
    </article>
  )
}
