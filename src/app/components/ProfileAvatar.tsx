import { useEffect, useState } from "react"
import { PublicProfile } from "../following"

export function ProfileAvatar({
  profile,
  large = false,
}: {
  profile: PublicProfile
  large?: boolean
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => setFailed(false), [profile.avatar])

  return (
    <div
      className={`${
        large ? "h-24 w-24 text-3xl" : "h-9 w-9 text-sm"
      } flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#22a05e] bg-zinc-900 font-black text-[#22a05e]`}
    >
      {profile.avatar && !failed ? (
        <img
          src={profile.avatar}
          alt={`Foto de ${profile.name}`}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        profile.name.charAt(0).toUpperCase()
      )}
    </div>
  )
}
