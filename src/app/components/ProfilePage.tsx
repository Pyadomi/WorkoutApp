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
import { loadProfilePosts } from "../social"
import { supabase } from "../supabaseClient"
import { Post, User } from "../types"
import { ActivityCalendar } from "./ActivityCalendar"
import { FollowButton } from "./FollowButton"
import { ConnectionType, FollowListDialog } from "./FollowListDialog"
import { Icons } from "./Icons"
import { PostCard } from "./PostCard"
import { ProfileAvatar } from "./ProfileAvatar"

interface ProfilePageProps {
  username: string
  currentUser: User
  onCurrentUserUpdated: (user: User) => void
  onBack: () => void
  onFollowingChanged: () => void
  onPostUpdated: (post: Post) => void
}

const PROFILE_FIELDS = "id,name,username,bio,avatar,created_at"
const MAX_AVATAR_SIZE = 5 * 1024 * 1024
const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"]

const classifyBmi = (bmi: number) => {
  if (bmi < 18.5) return "Abaixo do peso"
  if (bmi < 25) return "Peso adequado"
  if (bmi < 30) return "Sobrepeso"
  return "Obesidade"
}

export function ProfilePage({
  username,
  currentUser,
  onCurrentUserUpdated,
  onBack,
  onFollowingChanged,
  onPostUpdated,
}: ProfilePageProps) {
  const navigate = useNavigate()
  const [profile, setProfile] = useState<User | null>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [counts, setCounts] = useState<ProfileCounts>({
    followers_count: 0,
    following_count: 0,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [isFollowing, setIsFollowing] = useState(false)
  const [followLoading, setFollowLoading] = useState(false)
  const [activeList, setActiveList] = useState<ConnectionType | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState("")
  const [draft, setDraft] = useState({ name: "", username: "", bio: "" })
  const [bodyDraft, setBodyDraft] = useState({ height: "", weight: "" })

  const loadProfile = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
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

      const [postData, loadedCounts, followStatus] = await Promise.all([
        loadProfilePosts(profileData.id, currentUser.id),
        getProfileCounts(profileData.id),
        getFollowStatus(currentUser.id, profileData.id),
      ])

      const loadedProfile = profileData as User
      setProfile(loadedProfile)
      setPosts(postData)
      setCounts(loadedCounts)
      setIsFollowing(followStatus)
      setDraft({
        name: loadedProfile.name,
        username: loadedProfile.username,
        bio: loadedProfile.bio || "",
      })
      if (profileData.id === currentUser.id) {
        const { data: bodyMetrics, error: bodyError } = await supabase
          .from("user_body_metrics")
          .select("height_cm,weight_kg")
          .eq("user_id", currentUser.id)
          .maybeSingle()
        if (bodyError) throw bodyError
        setBodyDraft({
          height: bodyMetrics ? String(bodyMetrics.height_cm) : "",
          weight: bodyMetrics ? String(bodyMetrics.weight_kg) : "",
        })
      }
    } catch (error) {
      console.error("Error loading public profile:", error)
      setLoadError(true)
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
  const bodyValues = {
    height: Number(bodyDraft.height),
    weight: Number(bodyDraft.weight),
  }
  const hasBodyValues = Boolean(bodyDraft.height || bodyDraft.weight)
  const validBodyValues =
    !hasBodyValues ||
    (Boolean(bodyDraft.height && bodyDraft.weight) &&
      bodyValues.height >= 80 &&
      bodyValues.height <= 250 &&
      bodyValues.weight >= 20 &&
      bodyValues.weight <= 400)
  const bmi =
    hasBodyValues && validBodyValues
      ? bodyValues.weight / Math.pow(bodyValues.height / 100, 2)
      : null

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
      onFollowingChanged()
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
    if (!profile || !isOwner || saving) return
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
    if (!validBodyValues) {
      toast.error("Informe altura entre 80 e 250 cm e peso entre 20 e 400 kg")
      return
    }

    setSaving(true)
    let uploadedPath = ""
    let profileSaved = false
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
        uploadedPath = path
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
      profileSaved = true
      const updated = data as User
      setProfile(updated)
      onCurrentUserUpdated({ ...currentUser, ...updated })
      setAvatarFile(null)
      setAvatarPreview("")

      let metricsFailed = false
      if (hasBodyValues) {
        const { error: bodyError } = await supabase
          .from("user_body_metrics")
          .upsert(
            {
              user_id: currentUser.id,
              height_cm: bodyValues.height,
              weight_kg: bodyValues.weight,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          )
        if (bodyError) {
          console.error("Error saving body metrics:", bodyError)
          metricsFailed = true
        }
      }

      if (metricsFailed) toast.warning("Perfil salvo, mas não foi possível atualizar as medidas corporais.")
      else toast.success(hasBodyValues ? "Perfil e medidas corporais atualizados" : "Perfil atualizado")
      if (!metricsFailed) setEditing(false)
      if (updated.username !== username) {
        navigate(`/profile/${updated.username}`, { replace: true })
      }
    } catch (error: any) {
      if (uploadedPath && !profileSaved) await supabase.storage.from("forge-photos").remove([uploadedPath])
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
      let copied = false
      try {
        copied = document.execCommand("copy")
      } catch {
        // Some browsers deny clipboard access.
      }
      input.remove()
      if (!copied) {
        toast.error("Não foi possível copiar o link. Copie o endereço no navegador.")
        return
      }
    }
    setCopied(true)
    toast.success("Link do perfil copiado")
    window.setTimeout(() => setCopied(false), 2000)
  }

  if (loading) {
    return (
      <div className="space-y-4" role="status">
        <p className="text-sm text-zinc-400">Carregando perfil…</p>
        <div className="h-56 animate-pulse rounded-2xl border border-zinc-900 bg-zinc-950" />
        <div className="h-40 animate-pulse rounded-2xl border border-zinc-900 bg-zinc-950" />
      </div>
    )
  }

  if (!profile || loadError) {
    return (
      <div className="rounded-2xl border border-zinc-900 bg-zinc-950 p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-900 text-zinc-500">
          <Icons.User />
        </div>
        <h2 className="font-black text-white">{loadError ? "Não foi possível carregar este perfil" : "Perfil não encontrado"}</h2>
        <p className="mt-1 text-xs text-zinc-500">
          {loadError ? "Verifique sua conexão e tente novamente." : "Confira o endereço e tente novamente."}
        </p>
        <button
          onClick={onBack}
          className="mt-5 rounded-xl bg-[#22a05e] px-4 py-2 text-xs font-black text-black"
        >
          Voltar ao app
        </button>
        {loadError && <button className="min-h-11 px-4 text-sm font-bold text-[#58c98b]" onClick={loadProfile}>Tentar novamente</button>}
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
                  disabled={saving}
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
              <div className="border-t border-zinc-800 pt-3">
                <p className="font-mono text-[9px] font-bold uppercase text-[#22a05e]">
                  Informações corporais privadas
                </p>
                <p className="mt-1 text-[10px] text-zinc-500">
                  Altura e peso ficam visíveis apenas para você.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label>
                    <span className="mb-1 block text-[10px] text-zinc-500">
                      Altura (cm)
                    </span>
                    <input
                      type="number"
                      min="80"
                      max="250"
                      step="0.1"
                      inputMode="decimal"
                      value={bodyDraft.height}
                      onChange={(event) =>
                        setBodyDraft({
                          ...bodyDraft,
                          height: event.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white outline-none focus:border-[#22a05e]"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block text-[10px] text-zinc-500">
                      Peso atual (kg)
                    </span>
                    <input
                      type="number"
                      min="20"
                      max="400"
                      step="0.1"
                      inputMode="decimal"
                      value={bodyDraft.weight}
                      onChange={(event) =>
                        setBodyDraft({
                          ...bodyDraft,
                          weight: event.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white outline-none focus:border-[#22a05e]"
                    />
                  </label>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-zinc-900 p-3">
                  <div>
                    <p className="text-[9px] uppercase text-zinc-500">
                      IMC calculado
                    </p>
                    <p className="text-lg font-black text-white">
                      {bmi ? bmi.toFixed(1) : "—"}
                    </p>
                  </div>
                  <p className="text-right text-xs font-bold text-[#22a05e]">
                    {bmi ? classifyBmi(bmi) : "Preencha valores válidos"}
                  </p>
                </div>
              </div>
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

      {isOwner && (
        <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => navigate("/alterar-senha")}
          className="min-h-11 self-start rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-sm font-bold text-zinc-200 hover:text-[#58c98b] focus-visible:outline-2 focus-visible:outline-[#58c98b]"
        >
          Alterar senha
        </button>
        <button type="button" onClick={() => navigate("/peso")} className="min-h-11 rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-sm font-bold text-zinc-200 hover:text-[#58c98b] focus-visible:outline-[#58c98b]">
          Evolução corporal
        </button>
        </div>
      )}
      <ActivityCalendar profileId={profile.id} />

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
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                onPostUpdated={(updated) => {
                  setPosts((current) =>
                    current.map((item) =>
                      item.id === updated.id ? updated : item,
                    ),
                  )
                  onPostUpdated(updated)
                }}
                onDeleted={(postId) =>
                  setPosts((current) =>
                    current.filter((item) => item.id !== postId),
                  )
                }
                onOpen={() =>
                  navigate(`/post/${post.id}`, {
                    state: { from: `/profile/${profile.username}` },
                  })
                }
                onOpenAuthor={undefined}
              />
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
          onRelationshipChanged={() => {
            refreshCounts()
            onFollowingChanged()
          }}
        />
      )}
    </div>
  )
}
