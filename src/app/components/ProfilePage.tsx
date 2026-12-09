import { ChangeEvent, useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import {
  getFollowStatus,
  getProfileCounts,
  ProfileCounts,
  PublicProfile,
  setFollowRelationship,
} from "../following"
import { supabase } from "../supabaseClient"
import { Post, User } from "../types"
import { FollowButton } from "./FollowButton"
import { ConnectionType, FollowListDialog } from "./FollowListDialog"
import { Icons } from "./Icons"
import { ProfileAvatar } from "./ProfileAvatar"

interface ProfilePageProps {
  username: string
  currentUser: User
  onCurrentUserUpdated: (user: User) => void
  onBack: () => void
}

const PROFILE_FIELDS = "id,name,username,bio,avatar,created_at"
const MAX_AVATAR_SIZE = 5 * 1024 * 1024
const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"]

export function ProfilePage({
  username,
  currentUser,
  onCurrentUserUpdated,
  onBack,
}: ProfilePageProps) {
  const navigate = useNavigate()
  const [profile, setProfile] = useState<User | null>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [counts, setCounts] = useState<ProfileCounts>({
    followers_count: 0,
    following_count: 0,
  })
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [isFollowing, setIsFollowing] = useState(false)
  const [followLoading, setFollowLoading] = useState(false)
  const [activeList, setActiveList] = useState<ConnectionType | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState("")
  const [draft, setDraft] = useState({ name: "", username: "", bio: "" })

  const loadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const { data: profileData, error: profileError } = await supabase
        .from("users")
        .select(PROFILE_FIELDS)
        .eq("username", username)
        .maybeSingle()
      if (profileError) throw profileError

      if (!profileData) {
        setProfile(null)
        setPosts([])
        return
      }

      const [{ data: postData, error: postError }, loadedCounts, followStatus] =
        await Promise.all([
          supabase
            .from("posts")
            .select("*")
            .eq("user_id", profileData.id)
            .order("created_at", { ascending: false }),
          getProfileCounts(profileData.id),
          getFollowStatus(currentUser.id, profileData.id),
        ])
      if (postError) throw postError

      const loadedProfile = profileData as User
      setProfile(loadedProfile)
      setPosts((postData || []) as Post[])
      setCounts(loadedCounts)
      setIsFollowing(followStatus)
      setDraft({
        name: loadedProfile.name,
        username: loadedProfile.username,
        bio: loadedProfile.bio || "",
      })
    } catch (error) {
      console.error("Error loading public profile:", error)
      toast.error("Não foi possível carregar este perfil")
    } finally {
      setLoading(false)
    }
  }, [currentUser.id, username])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  useEffect(
    () => () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    },
    [avatarPreview],
  )

  const isOwner = profile?.id === currentUser.id

  const refreshCounts = async () => {
    if (!profile) return
    try {
      setCounts(await getProfileCounts(profile.id))
    } catch (error) {
      console.error("Error refreshing profile counts:", error)
    }
  }

  const toggleFollow = async () => {
    if (!profile || isOwner || followLoading) return
    const wasFollowing = isFollowing
    const shouldFollow = !wasFollowing
    setIsFollowing(shouldFollow)
    setCounts((current) => ({
      ...current,
      followers_count: Math.max(
        0,
        current.followers_count + (shouldFollow ? 1 : -1),
      ),
    }))
    setFollowLoading(true)

    try {
      await setFollowRelationship(
        currentUser.id,
        profile as PublicProfile,
        shouldFollow,
      )
      await refreshCounts()
      toast.success(
        shouldFollow
          ? "Agora você segue este atleta"
          : "Você deixou de seguir este atleta",
      )
    } catch (error) {
      console.error("Error updating follow relationship:", error)
      setIsFollowing(wasFollowing)
      setCounts((current) => ({
        ...current,
        followers_count: Math.max(
          0,
          current.followers_count + (shouldFollow ? -1 : 1),
        ),
      }))
      toast.error("Não foi possível atualizar o relacionamento")
    } finally {
      setFollowLoading(false)
    }
  }

  const handleAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      toast.error("Use uma imagem JPG, PNG ou WebP")
      return
    }
    if (file.size > MAX_AVATAR_SIZE) {
      toast.error("A imagem deve ter no máximo 5 MB")
      return
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  const saveProfile = async () => {
    if (!profile || !isOwner) return
    const name = draft.name.trim()
    const nextUsername = draft.username.trim().toLowerCase()
    const bio = draft.bio.trim()
    if (name.length < 2 || name.length > 60) {
      toast.error("O nome deve ter entre 2 e 60 caracteres")
      return
    }
    if (!/^[a-z0-9_]{3,30}$/.test(nextUsername)) {
      toast.error("Use 3 a 30 letras minúsculas, números ou _ no usuário")
      return
    }
    if (bio.length > 160) {
      toast.error("A biografia deve ter no máximo 160 caracteres")
      return
    }

    setSaving(true)
    try {
      let avatar = profile.avatar || null
      if (avatarFile) {
        const extension =
          avatarFile.type === "image/png"
            ? "png"
            : avatarFile.type === "image/webp"
              ? "webp"
              : "jpg"
        const path = `${currentUser.id}/profile/${crypto.randomUUID()}.${extension}`
        const { error: uploadError } = await supabase.storage
          .from("forge-photos")
          .upload(path, avatarFile, {
            contentType: avatarFile.type,
            cacheControl: "3600",
          })
        if (uploadError) throw uploadError
        avatar = supabase.storage.from("forge-photos").getPublicUrl(path)
          .data.publicUrl
      }

      const { data, error } = await supabase
        .from("users")
        .update({ name, username: nextUsername, bio, avatar })
        .eq("id", currentUser.id)
        .select(PROFILE_FIELDS)
        .single()
      if (error) throw error

      const updated = data as User
      setProfile(updated)
      onCurrentUserUpdated({ ...currentUser, ...updated })
      setAvatarFile(null)
      setAvatarPreview("")
      setEditing(false)
      toast.success("Perfil atualizado")
      if (updated.username !== username) {
        navigate(`/profile/${updated.username}`, { replace: true })
      }
    } catch (error: any) {
      console.error("Error updating profile:", error)
      toast.error(
        error?.code === "23505"
          ? "Este nome de usuário já está em uso"
          : "Não foi possível salvar o perfil",
      )
    } finally {
      setSaving(false)
    }
  }

  const copyProfileLink = async () => {
    const link = window.location.href
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      const input = document.createElement("textarea")
      input.value = link
      input.style.position = "fixed"
      input.style.opacity = "0"
      document.body.appendChild(input)
      input.select()
      document.execCommand("copy")
      input.remove()
    }
    setCopied(true)
    toast.success("Link do perfil copiado")
    window.setTimeout(() => setCopied(false), 2000)
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-label="Carregando perfil">
        <div className="h-56 animate-pulse rounded-2xl border border-zinc-900 bg-zinc-950" />
        <div className="h-40 animate-pulse rounded-2xl border border-zinc-900 bg-zinc-950" />
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="rounded-2xl border border-zinc-900 bg-zinc-950 p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-900 text-zinc-500">
          <Icons.User />
        </div>
        <h2 className="font-black text-white">Perfil não encontrado</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Confira o endereço e tente novamente.
        </p>
        <button
          onClick={onBack}
          className="mt-5 rounded-xl bg-[#22a05e] px-4 py-2 text-xs font-black text-black"
        >
          Voltar ao app
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950">
        <div className="h-20 bg-[radial-gradient(circle_at_top_right,rgba(34,160,94,0.28),transparent_52%),linear-gradient(135deg,#101614,#090909)]" />
        <div className="-mt-12 px-5 pb-5">
          <div className="flex items-end justify-between">
            <ProfileAvatar
              profile={{ ...profile, avatar: avatarPreview || profile.avatar }}
              large
            />
            <div className="mb-1 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={copyProfileLink}
                className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-[10px] font-bold text-zinc-300"
              >
                <Icons.Share2 />
                {copied ? "COPIADO" : "COPIAR LINK"}
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setEditing((value) => !value)}
                  className="rounded-xl bg-[#22a05e] px-3 py-2 text-[10px] font-black text-black"
                >
                  {editing ? "CANCELAR" : "EDITAR"}
                </button>
              )}
              {!isOwner && (
                <FollowButton
                  isFollowing={isFollowing}
                  loading={followLoading}
                  onClick={toggleFollow}
                />
              )}
            </div>
          </div>

          {!editing ? (
            <div className="mt-3">
              <h2 className="text-xl font-black text-white">{profile.name}</h2>
              <p className="font-mono text-xs text-[#22a05e]">
                @{profile.username}
              </p>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-400">
                {profile.bio ||
                  "Este atleta ainda não adicionou uma biografia."}
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="mb-1 block text-[10px] font-mono text-zinc-500">
                  FOTO DE PERFIL
                </span>
                <span className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-900 px-4 py-3 text-xs font-bold text-zinc-300">
                  <Icons.Camera />
                  {avatarFile
                    ? avatarFile.name
                    : "Escolher JPG, PNG ou WebP (até 5 MB)"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleAvatar}
                  />
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-mono text-zinc-500">
                  NOME DE EXIBIÇÃO
                </span>
                <input
                  value={draft.name}
                  maxLength={60}
                  onChange={(event) =>
                    setDraft({ ...draft, name: event.target.value })
                  }
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-white outline-none focus:border-[#22a05e]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-mono text-zinc-500">
                  NOME DE USUÁRIO
                </span>
                <input
                  value={draft.username}
                  maxLength={30}
                  onChange={(event) =>
                    setDraft({ ...draft, username: event.target.value })
                  }
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 font-mono text-sm text-white outline-none focus:border-[#22a05e]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-mono text-zinc-500">
                  BIOGRAFIA
                </span>
                <textarea
                  value={draft.bio}
                  maxLength={160}
                  rows={3}
                  onChange={(event) =>
                    setDraft({ ...draft, bio: event.target.value })
                  }
                  className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-white outline-none focus:border-[#22a05e]"
                />
                <span className="mt-1 block text-right font-mono text-[9px] text-zinc-600">
                  {draft.bio.length}/160
                </span>
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={saveProfile}
                className="w-full rounded-xl bg-[#22a05e] py-3 text-xs font-black text-black disabled:opacity-50"
              >
                {saving ? "SALVANDO..." : "SALVAR ALTERAÇÕES"}
              </button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 border-t border-zinc-900">
          <button
            type="button"
            onClick={() => setActiveList("followers")}
            className="border-r border-zinc-900 py-3 text-center transition hover:bg-zinc-900/60"
          >
            <p className="text-lg font-black text-white">
              {counts.followers_count}
            </p>
            <p className="font-mono text-[9px] uppercase text-zinc-500">
              Seguidores
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveList("following")}
            className="border-r border-zinc-900 py-3 text-center transition hover:bg-zinc-900/60"
          >
            <p className="text-lg font-black text-white">
              {counts.following_count}
            </p>
            <p className="font-mono text-[9px] uppercase text-zinc-500">
              Seguindo
            </p>
          </button>
          <div className="py-3 text-center">
            <p className="text-lg font-black text-white">{posts.length}</p>
            <p className="font-mono text-[9px] uppercase text-zinc-500">
              Treinos
            </p>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="font-mono text-[9px] font-bold uppercase text-[#22a05e]">
              Atividade
            </p>
            <h3 className="text-sm font-black uppercase text-white">
              Publicações e treinos
            </h3>
          </div>
          <span className="font-mono text-[10px] text-zinc-600">
            {posts.length} PUBLICAÇÕES
          </span>
        </div>
        {posts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-8 text-center">
            <Icons.Dumbbell />
            <p className="mt-3 text-sm font-bold text-zinc-300">
              Nenhum treino publicado
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              As publicações aparecerão aqui após um treino concluído.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => (
              <article
                key={post.id}
                className="rounded-2xl border border-zinc-900 bg-zinc-950 p-4"
              >
                <div className="flex items-center gap-2.5">
                  <ProfileAvatar profile={profile} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">
                      {profile.name}
                    </p>
                    <p className="font-mono text-[9px] text-zinc-500">
                      @{profile.username} · {post.date}
                    </p>
                  </div>
                  <span className="max-w-32 truncate rounded border border-[#22a05e]/20 bg-[#22a05e]/5 px-2 py-1 font-mono text-[9px] font-bold text-[#22a05e]">
                    {post.workout_name}
                  </span>
                </div>
                {post.photo && (
                  <img
                    src={post.photo}
                    alt="Registro do treino"
                    className="mt-3 max-h-80 w-full rounded-xl object-cover"
                  />
                )}
                {post.caption && (
                  <p className="mt-3 text-xs leading-relaxed text-zinc-300">
                    {post.caption}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
      {activeList && (
        <FollowListDialog
          profile={profile as PublicProfile}
          currentUser={currentUser}
          type={activeList}
          onClose={() => setActiveList(null)}
          onRelationshipChanged={refreshCounts}
        />
      )}
    </div>
  )
}
