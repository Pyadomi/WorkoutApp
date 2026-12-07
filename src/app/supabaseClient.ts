import {
  createClient,
  SupabaseClient,
} from "@supabase/supabase-js";

// Configuração do Supabase
// As variáveis de ambiente devem ser configuradas no Supabase connection
const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://qwzzpfhabqexwelmeaix.supabase.co";
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF3enpwZmhhYnFleHdlbG1lYWl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5NTQ5NjEsImV4cCI6MjA5NjUzMDk2MX0.XiX1GbTGPTzZH3kZt106C1-u5EiMsbJzOUW5xj1GYyk";

export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabaseAnonKey,
);

// Helper para obter o usuário atual
export const getCurrentUser = async () => {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error) {
    if (error.name !== "AuthSessionMissingError") {
      console.error("Error getting user:", error);
    }
    return null;
  }
  return user;
};

// Helper para sign out
export const signOut = async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Error signing out:", error);
  }
};