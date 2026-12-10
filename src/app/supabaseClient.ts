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

const callbackFragment = new URLSearchParams(window.location.hash.slice(1))
const callbackQuery = new URLSearchParams(window.location.search)
export const authCallbackType = callbackFragment.get("type")
export const hasAuthCallback = ["access_token", "code", "error", "error_code"].some(
  (key) => callbackFragment.has(key) || callbackQuery.has(key),
)

declare global {
  var __workoutSupabaseClient: SupabaseClient | undefined
}

export const supabase: SupabaseClient =
  globalThis.__workoutSupabaseClient ??
  createClient(supabaseUrl, supabaseAnonKey)

if (import.meta.env.DEV) {
  globalThis.__workoutSupabaseClient = supabase
}

// Helper para sign out
export const signOut = async () => {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
