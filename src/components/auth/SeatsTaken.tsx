import { useEffect, useState } from "react"
import { getSeats, type Seats } from "@/api/auth"
import { t, useLang } from "@/lib/i18n"

/** How many people have joined, and how many can. Nothing while that is unknown or without a limit. */
export function SeatsTaken({ className }: { className?: string }) {
  useLang()
  const [seats, setSeats] = useState<Seats | null>(null)

  useEffect(() => {
    let isMounted = true
    getSeats().then(
      (answer) => {
        if (isMounted) setSeats(answer)
      },
      () => {
        // only nice to know
      }
    )
    return () => {
      isMounted = false
    }
  }, [])

  if (!seats?.max) return null
  // free seats go to the people who are waiting first
  const full = (seats.free ?? 0) <= seats.waiting
  return (
    <span className={className}>
      {t(full ? "{users} of {max} seats taken, join the waiting list" : "{users} of {max} seats taken", {
        users: seats.users,
        max: seats.max,
      })}
    </span>
  )
}
