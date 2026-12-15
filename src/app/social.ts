import { supabase } from "./supabaseClient"
import { Post } from "./types"

type StoredPost = Omit<Post, "likes" | "has_liked" | "comments">
const MAX_POST_PHOTO_SIZE = 5 * 1024 * 1024
const ALLOWED_POST_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"]

const photoPath = (url: string, userId: string) => {
  const marker = "/forge-photos/"
  const path = decodeURIComponent(url.split(marker)[1]?.split("?")[0] || "")
  return path.startsWith(`${userId}/`) ? path : ""
}

async function removePhotoIfUnused(
  url: string,
  userId: string,
  postId: string,
) {
  const path = photoPath(url, userId)
  if (!path) return
  const { count, error } = await supabase
    .from("posts")
    .select("id", { count: "exact", head: true })
    .eq("photo", url)
    .neq("id", postId)
  if (error) throw error
  if (!count) {
    const { error: removeError } = await supabase.storage
      .from("forge-photos")
      .remove([path])
    if (removeError) throw removeError
  }
}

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

export async function loadExplorePosts(currentUserId: string) {
  const { data, error } = await supabase.from("posts").select("*").order("created_at", { ascending: false }).limit(50)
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
    const { data, error } = await supabase
      .from("post_likes")
      .delete()
      .eq("post_id", post.id)
      .eq("user_id", currentUserId)
      .select("post_id")
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error("Curtida não encontrada")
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

export async function deletePostComment(post: Post, commentId: string, currentUserId: string) {
  if (!post.comments?.some((comment) => comment.id === commentId && comment.author === currentUserId)) {
    throw new Error("Você só pode excluir seus próprios comentários.")
  }
  const { data, error } = await supabase
    .from("post_comments")
    .delete()
    .eq("id", commentId)
    .eq("post_id", post.id)
    .eq("user_id", currentUserId)
    .select("id")
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error("Comentário não encontrado ou sem permissão para excluir.")
  return { ...post, comments: post.comments.filter((comment) => comment.id !== commentId) }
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
      await removePhotoIfUnused(post.photo, currentUserId, post.id)
    } catch (error) {
      console.warn("Post deleted, but its image could not be removed:", error)
    }
  }
}

export async function updatePost(
  post: Post,
  currentUserId: string,
  caption: string,
  photoFile: File | null,
  removePhoto: boolean,
) {
  if (post.user_id !== currentUserId) {
    throw new Error("Você só pode editar suas próprias publicações")
  }
  const nextCaption = caption.trim()
  if (nextCaption.length > 2000) {
    throw new Error("A legenda deve ter no máximo 2000 caracteres")
  }
  if (
    photoFile &&
    (!ALLOWED_POST_PHOTO_TYPES.includes(photoFile.type) ||
      photoFile.size > MAX_POST_PHOTO_SIZE)
  ) {
    throw new Error("Use uma imagem JPG, PNG ou WebP de até 5 MB")
  }

  let uploadedPath = ""
  let nextPhoto = removePhoto ? "" : post.photo || ""
  try {
    if (photoFile) {
      const extension =
        photoFile.type === "image/png"
          ? "png"
          : photoFile.type === "image/webp"
            ? "webp"
            : "jpg"
      uploadedPath = `${currentUserId}/posts/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage
        .from("forge-photos")
        .upload(uploadedPath, photoFile, {
          contentType: photoFile.type,
          cacheControl: "3600",
        })
      if (uploadError) throw uploadError
      nextPhoto = supabase.storage
        .from("forge-photos")
        .getPublicUrl(uploadedPath).data.publicUrl
    }

    const { data, error } = await supabase
      .from("posts")
      .update({ caption: nextCaption, photo: nextPhoto })
      .eq("id", post.id)
      .eq("user_id", currentUserId)
      .select("*")
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error("Publicação não encontrada ou sem permissão")

    if (post.photo && post.photo !== nextPhoto) {
      try {
        await removePhotoIfUnused(post.photo, currentUserId, post.id)
      } catch (error) {
        console.warn(
          "Post updated, but its old image could not be removed:",
          error,
        )
      }
    }
    return {
      ...post,
      caption: data.caption || "",
      photo: data.photo || "",
    }
  } catch (error) {
    if (uploadedPath) {
      await supabase.storage.from("forge-photos").remove([uploadedPath])
    }
    throw error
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
