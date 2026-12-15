import { FormEvent, useState } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import { PublicProfile } from "../following"
import { supabase } from "../supabaseClient"
import { User } from "../types"
import { Icons } from "./Icons"
import { ProfileAvatar } from "./ProfileAvatar"

interface ProfileSearchProps {
  currentUser: User
}

export function ProfileSearch({ currentUser, onBack }: ProfileSearchProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<PublicProfile[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  const search = async (event: FormEvent) => {
    event.preventDefault()
    if (loading) return
    const term = query.trim()
    if (!term) {
      setResults([])
      setSearched(false)
      return
    }
    setLoading(true)
    setSearched(true)
    try {
      const { data, error } = await supabase.rpc("search_profiles", {
        search_term: term,
      })
      if (error) throw error
      setResults(
        ((data || []) as PublicProfile[]).filter(
          (profile) => profile.id !== currentUser.id,
        ),
      )
    } catch (error) {
      console.error("Error searching profiles:", error)
      toast.error("Não foi possível pesquisar perfis")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={search} className="flex gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nome ou @username"
          aria-label="Nome ou nome de usuário"
          maxLength={60}
          autoFocus
          className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-white outline-none focus:border-[#22a05e]"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="min-h-11 rounded-full bg-white px-3 text-sm font-extrabold text-black disabled:opacity-50"
        >
          {loading ? "..." : "BUSCAR"}
        </button>
      </form>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-16 animate-pulse rounded-2xl bg-zinc-900"
            />
          ))}
        </div>
      ) : searched && results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-zinc-900 text-zinc-500">
            <Icons.User />
          </div>
          <p className="mt-3 text-sm font-bold text-zinc-300">
            Nenhum perfil encontrado
          </p>
          <p className="mt-1 text-xs text-zinc-600">
            Tente outra parte do nome ou username.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {results.map((profile) => (
            <button
              type="button"
              key={profile.id}
              onClick={() => navigate(`/profile/${profile.username}`, { state: { from: "/search" } })}
              className="flex w-full items-center gap-3 rounded-2xl border border-zinc-900 bg-zinc-950 p-3 text-left transition hover:border-zinc-800"
            >
              <ProfileAvatar profile={profile} />
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold text-white">
                  {profile.name}
                </span>
                <span className="block truncate font-mono text-[10px] text-[#22a05e]">
                  @{profile.username}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

//for commit
