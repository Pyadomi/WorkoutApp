interface FollowButtonProps {
  isFollowing: boolean
  loading: boolean
  onClick: () => void
  compact?: boolean
}

export function FollowButton({
  isFollowing,
  loading,
  onClick,
  compact = false,
}: FollowButtonProps) {
  return (
    <button
      type="button"
      disabled={loading}
      onClick={onClick}
      aria-label={isFollowing ? "Deixar de seguir" : "Seguir usuário"}
      className={`rounded-xl font-black transition disabled:cursor-wait disabled:opacity-60 ${
        compact ? "px-3 py-2 text-[10px]" : "px-4 py-2.5 text-xs"
      } ${
        isFollowing
          ? "border border-zinc-700 bg-zinc-900 text-zinc-200"
          : "bg-[#22a05e] text-black"
      }`}
    >
      {loading ? "AGUARDE..." : isFollowing ? "SEGUINDO" : "SEGUIR"}
    </button>
  )
}
