import { useEffect, useState } from "react"
import { PublicProfile } from "../following"

export function ProfileAvatar({
  profile,
  large = false,
}: {
  profile: Pick<PublicProfile, "name" | "avatar">
  large?: boolean
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => setFailed(false), [profile.avatar])

  return (
    <div
      className={`${
        large ? "size-20 border-2 border-forge-accent text-2xl" : "size-10 border border-forge-border text-sm"
      } flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-forge-pill font-black text-rose-400`}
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
