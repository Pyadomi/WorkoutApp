import { createClient, SupabaseClient } from "@supabase/supabase-js"
import {
  projectId as connectedProjectId,
  publicAnonKey as connectedPublicAnonKey,
} from "../../utils/supabase/info"

// Configuração do Supabase
// Vercel usa as variáveis Vite; o Preview do Make usa a conexão do projeto.
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL?.trim() ||
  `https://${connectedProjectId}.supabase.co`
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || connectedPublicAnonKey

declare global {
  var __workoutSupabaseClient: SupabaseClient | undefined
}

export const supabase: SupabaseClient =
  globalThis.__workoutSupabaseClient ??
  createClient(supabaseUrl, supabaseAnonKey)

if (import.meta.env.DEV) {
  globalThis.__workoutSupabaseClient = supabase
}

// Helper para obter o usuário atual
export const getCurrentUser = async () => {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error) {
    if (error.name !== "AuthSessionMissingError") {
      console.error("Error getting user:", error)
    }
    return null
  }
  return user
}

// Helper para sign out
export const signOut = async () => {
  const { error } = await supabase.auth.signOut()
  if (error) {
    console.error("Error signing out:", error)
  }
}
