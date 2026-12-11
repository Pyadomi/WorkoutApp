import { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import { PublicProfile, setFollowRelationship } from "../following"
import { supabase } from "../supabaseClient"
import { User } from "../types"
import { FollowButton } from "./FollowButton"
import { Icons } from "./Icons"
import { ProfileAvatar } from "./ProfileAvatar"

export type ConnectionType = "followers" | "following"

interface FollowListDialogProps {
  profile: PublicProfile
  currentUser: User
  type: ConnectionType
  onClose: () => void
  onRelationshipChanged: () => void
}

export function FollowListDialog({
  profile,
  currentUser,
  type,
  onClose,
  onRelationshipChanged,
}: FollowListDialogProps) {
  const navigate = useNavigate()
  const [profiles, setProfiles] = useState<PublicProfile[]>([])
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set())
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  const loadConnections = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase.rpc("get_profile_connections", {
        profile_user_id: profile.id,
        connection_type: type,
      })
      if (error) throw error
      const loaded = (data || []) as PublicProfile[]
      setProfiles(loaded)

      const targetIds = loaded
        .map((item) => item.id)
        .filter((id) => id !== currentUser.id)
      if (targetIds.length === 0) {
        setFollowedIds(new Set())
      } else {
        const { data: relationships, error: relationshipsError } =
          await supabase
            .from("following")
            .select("following_user_id")
            .eq("user_id", currentUser.id)
            .in("following_user_id", targetIds)
        if (relationshipsError) throw relationshipsError
        setFollowedIds(
          new Set(
            (relationships || []).map(
              (relationship) => relationship.following_user_id,
            ),
          ),
        )
      }
    } catch (error) {
      console.error("Error loading follow list:", error)
      toast.error("Não foi possível carregar esta lista")
    } finally {
      setLoading(false)
    }
  }, [currentUser.id, profile.id, type])

  useEffect(() => {
    loadConnections()
  }, [loadConnections])

  const toggleFollow = async (target: PublicProfile) => {
    const wasFollowing = followedIds.has(target.id)
    const shouldFollow = !wasFollowing
    setFollowedIds((current) => {
      const next = new Set(current)
      shouldFollow ? next.add(target.id) : next.delete(target.id)
      return next
    })
    setLoadingIds((current) => new Set(current).add(target.id))

    try {
      await setFollowRelationship(currentUser.id, target, shouldFollow)
      if (
        profile.id === currentUser.id &&
        type === "following" &&
        !shouldFollow
      ) {
        setProfiles((current) =>
          current.filter((item) => item.id !== target.id),
        )
      }
      onRelationshipChanged()
      toast.success(
        shouldFollow
          ? "Agora você segue este atleta"
          : "Você deixou de seguir este atleta",
      )
    } catch (error) {
      console.error("Error updating follow relationship:", error)
      setFollowedIds((current) => {
        const next = new Set(current)
        wasFollowing ? next.add(target.id) : next.delete(target.id)
        return next
      })
      toast.error("Não foi possível atualizar o relacionamento")
    } finally {
      setLoadingIds((current) => {
        const next = new Set(current)
        next.delete(target.id)
        return next
      })
    }
  }

  const openProfile = (target: PublicProfile) => {
    onClose()
    navigate(`/profile/${target.username}`)
  }

  const title = type === "followers" ? "Seguidores" : "Seguindo"

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connections-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl border border-zinc-800 bg-zinc-950 pb-[env(safe-area-inset-bottom)] sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-zinc-900 px-5 py-4">
          <div>
            <p className="font-mono text-[9px] font-bold uppercase text-[#22a05e]">
              @{profile.username}
            </p>
            <h2
              id="connections-title"
              className="text-sm font-black uppercase text-white"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar lista"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 focus-visible:outline-[#58c98b]"
          >
            <Icons.Close />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain p-3">
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="h-16 animate-pulse rounded-2xl bg-zinc-900"
                />
              ))}
            </div>
          ) : profiles.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-zinc-900 text-zinc-500">
                <Icons.User />
              </div>
              <p className="mt-3 text-sm font-bold text-zinc-300">
                {type === "followers"
                  ? "Nenhum seguidor ainda"
                  : "Nenhum perfil seguido ainda"}
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                Esta lista será atualizada quando houver novos relacionamentos.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {profiles.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl p-3 hover:bg-zinc-900/70"
                >
                  <button
                    type="button"
                    onClick={() => openProfile(item)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <ProfileAvatar profile={item} />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold text-white">
                        {item.name}
                      </span>
                      <span className="block truncate font-mono text-[10px] text-zinc-500">
                        @{item.username}
                      </span>
                    </span>
                  </button>
                  {item.id !== currentUser.id && (
                    <FollowButton
                      compact
                      isFollowing={followedIds.has(item.id)}
                      loading={loadingIds.has(item.id)}
                      onClick={() => toggleFollow(item)}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
