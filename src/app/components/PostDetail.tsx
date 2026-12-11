import { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { loadPost } from "../social"
import { Post, User } from "../types"
import { PostCard } from "./PostCard"

interface PostDetailProps {
  postId: string
  currentUser: User
  onBack: (post: Post | null) => void
  onDeleted: (postId: string, post: Post) => void
  onPostUpdated: (post: Post) => void
}

export function PostDetail({
  postId,
  currentUser,
  onBack,
  onDeleted,
  onPostUpdated,
}: PostDetailProps) {
  const navigate = useNavigate()
  const [post, setPost] = useState<Post | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      setPost(await loadPost(postId, currentUser.id))
    } catch (error) {
      console.error("Error loading post:", error)
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [currentUser.id, postId])

  useEffect(() => {
    load()
  }, [load])

  if (loading) {
    return (
      <div role="status" className="rounded-2xl border border-zinc-900 bg-zinc-950 p-5 text-sm text-zinc-400">Carregando publicação…</div>
    )
  }

  if (!post || failed) {
    return (
      <div className="rounded-2xl border border-zinc-900 bg-zinc-950 p-8 text-center">
        <h2 className="font-black text-white">{failed ? "Não foi possível carregar a publicação" : "Publicação não encontrada"}</h2>
        <p className="mt-1 text-xs text-zinc-500">
          {failed ? "Verifique sua conexão e tente novamente." : "Ela pode ter sido excluída ou estar indisponível."}
        </p>
        <button
          type="button"
          onClick={() => onBack(null)}
          className="mt-5 rounded-xl bg-[#22a05e] px-4 py-2 text-xs font-black text-black"
        >
          Ir para o app
        </button>
        {failed && <button className="min-h-11 px-4 text-sm font-bold text-[#58c98b]" onClick={load}>Tentar novamente</button>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-[9px] font-bold uppercase text-[#22a05e]">
            Publicação
          </p>
          <h2 className="text-sm font-black uppercase text-white">
            Detalhes do treino
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onBack(post)}
          className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-300"
        >
          Fechar
        </button>
      </div>
      <PostCard
        post={post}
        currentUser={currentUser}
        onPostUpdated={(updated) => {
          setPost(updated)
          onPostUpdated(updated)
        }}
        onDeleted={(postId) => onDeleted(postId, post)}
        onOpenAuthor={() =>
          navigate(`/profile/${post.user_tag.replace(/^@/, "")}`, { state: { from: `/post/${post.id}` } })
        }
      />
    </div>
  )
}
