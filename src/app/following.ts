import { supabase } from "./supabaseClient"
import { User } from "./types"

export type PublicProfile = Pick<User, "id" | "name" | "username" | "bio" | "avatar" | "created_at">

export interface ProfileCounts {
  followers_count: number
  following_count: number
}

export async function getProfileCounts(
  profileId: string,
): Promise<ProfileCounts> {
  const { data, error } = await supabase.rpc("get_profile_counts", {
    profile_user_id: profileId,
  })
  if (error) throw error
  const counts = Array.isArray(data) ? data[0] : data
  return {
    followers_count: Number(counts?.followers_count || 0),
    following_count: Number(counts?.following_count || 0),
  }
}

export async function getFollowStatus(
  currentUserId: string,
  targetUserId: string,
) {
  if (currentUserId === targetUserId) return false
  const { data, error } = await supabase
    .from("following")
    .select("id")
    .eq("user_id", currentUserId)
    .eq("following_user_id", targetUserId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function setFollowRelationship(
  currentUserId: string,
  target: PublicProfile,
  shouldFollow: boolean,
) {
  if (currentUserId === target.id) {
    throw new Error("Você não pode seguir o próprio perfil")
  }

  if (shouldFollow) {
    const { error } = await supabase.from("following").insert({
      user_id: currentUserId,
      following_user_id: target.id,
      following_username: target.username,
      following_name: target.name,
      following_avatar: target.avatar || null,
      following_bio: target.bio || null,
    })
    if (error && error.code !== "23505") throw error
    return
  }

  const { error } = await supabase
    .from("following")
    .delete()
    .eq("user_id", currentUserId)
    .eq("following_user_id", target.id)
  if (error) throw error
}
