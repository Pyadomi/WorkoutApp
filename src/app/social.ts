import { supabase } from "./supabaseClient"
import { Post } from "./types"

type StoredPost = Omit<Post, "likes" | "has_liked" | "comments">

async function hydratePosts(
  storedPosts: StoredPost[],
  currentUserId: string,
): Promise<Post[]> {
  const postIds = storedPosts.map((post) => post.id)
  if (postIds.length === 0) return []

  const [
    { data: likes, error: likesError },
    { data: comments, error: commentsError },
  ] = await Promise.all([
    supabase
      .from("post_likes")
      .select("post_id,user_id")
      .in("post_id", postIds),
    supabase
      .from("post_comments")
      .select("id,post_id,user_id,user_name,text,created_at")
      .in("post_id", postIds)
      .order("created_at", { ascending: true }),
  ])
  if (likesError) throw likesError
  if (commentsError) throw commentsError

  return storedPosts.map((post) => ({
    ...post,
    likes: likes?.filter((like) => like.post_id === post.id).length || 0,
    has_liked:
      likes?.some(
        (like) => like.post_id === post.id && like.user_id === currentUserId,
      ) || false,
    comments:
      comments
        ?.filter((comment) => comment.post_id === post.id)
        .map((comment) => ({
          id: comment.id,
          author: comment.user_id,
          author_name: comment.user_name,
          text: comment.text,
          created_at: comment.created_at,
        })) || [],
  }))
}

export async function loadFeedPosts(currentUserId: string) {
  const { data, error } = await supabase.rpc("get_feed_posts")
  if (error) throw error
  return hydratePosts((data || []) as StoredPost[], currentUserId)
}

export async function loadProfilePosts(
  profileId: string,
  currentUserId: string,
) {
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .eq("user_id", profileId)
    .order("created_at", { ascending: false })
  if (error) throw error
  return hydratePosts((data || []) as StoredPost[], currentUserId)
}

export async function loadPost(postId: string, currentUserId: string) {
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .eq("id", postId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const [post] = await hydratePosts([data as StoredPost], currentUserId)
  return post
}

export async function togglePostLike(post: Post, currentUserId: string) {
  if (post.has_liked) {
    const { error } = await supabase
      .from("post_likes")
      .delete()
      .eq("post_id", post.id)
      .eq("user_id", currentUserId)
    if (error) throw error
  } else {
    const { error } = await supabase
      .from("post_likes")
      .insert({ post_id: post.id, user_id: currentUserId })
    if (error) throw error
  }

  return {
    ...post,
    has_liked: !post.has_liked,
    likes: Math.max(0, post.likes + (post.has_liked ? -1 : 1)),
  }
}

export async function createPostComment(
  post: Post,
  currentUserId: string,
  currentUserName: string,
  text: string,
) {
  const { data, error } = await supabase
    .from("post_comments")
    .insert({
      post_id: post.id,
      user_id: currentUserId,
      user_name: currentUserName,
      text,
    })
    .select("id,user_id,user_name,text,created_at")
    .single()
  if (error) throw error

  return {
    ...post,
    comments: [
      ...(post.comments || []),
      {
        id: data.id,
        author: data.user_id,
        author_name: data.user_name,
        text: data.text,
        created_at: data.created_at,
      },
    ],
  }
}

export async function deletePost(post: Post, currentUserId: string) {
  if (post.user_id !== currentUserId) {
    throw new Error("Você só pode excluir suas próprias publicações")
  }

  const { data, error } = await supabase
    .from("posts")
    .delete()
    .eq("id", post.id)
    .eq("user_id", currentUserId)
    .select("id")
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error("Publicação não encontrada ou sem permissão")

  if (post.photo) {
    try {
      const marker = "/forge-photos/"
      const path = decodeURIComponent(
        post.photo.split(marker)[1]?.split("?")[0] || "",
      )
      if (path.startsWith(`${currentUserId}/`)) {
        await supabase.storage.from("forge-photos").remove([path])
      }
    } catch (error) {
      console.warn("Post deleted, but its image could not be removed:", error)
    }
  }
}

export async function sharePost(post: Post) {
  const url = `${window.location.origin}${window.location.pathname}#/post/${post.id}`
  if (navigator.share) {
    await navigator.share({
      title: `${post.user_name} no Workout App`,
      text: post.caption || post.workout_name,
      url,
    })
    return "shared"
  }

  await navigator.clipboard.writeText(url)
  return "copied"
}
