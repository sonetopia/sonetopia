import type { Message } from "@/lib/i18n"

/** Where people can chip in. Add a link here and it shows up in the support dialog. */
export const SUPPORT_LINKS = [
  {
    id: "trakteer",
    label: "Trakteer",
    hint: "Local payment methods in Indonesia",
    url: "https://trakteer.id/luckyabdillah",
  },
  {
    id: "paypal",
    label: "PayPal",
    hint: "Worldwide",
    url: "https://paypal.me/luckyabdillah",
  },
] as const

/** The project's code, which people can star, report issues on, or contribute to. */
export const GITHUB_URL = "https://github.com/sonetopia/sonetopia"

/** Other ways to help than money; the support dialog shows this under the payment links. */
export const SUPPORT_OPEN_SOURCE = {
  text: "Money is not the only way to help. Sonetopia is open source, so a star, a bug report or a pull request on GitHub means just as much.",
  label: "Sonetopia on GitHub",
  hint: "Star it, report an issue or contribute code",
  url: GITHUB_URL,
} as const

export type SupportReason = "general" | "users" | "storage"

export const SUPPORT_EVENT = "sonetopia:support"

/** Asks the app to open the support dialog; safe to call from anywhere, including non-React code. */
export function announceSupport(reason: SupportReason) {
  window.dispatchEvent(new CustomEvent<SupportReason>(SUPPORT_EVENT, { detail: reason }))
}

export const SUPPORT_COPY: Record<SupportReason, { title: Message; body: Message[] }> = {
  general: {
    title: "Support Sonetopia",
    body: [
      "Sonetopia is made and run by one person, and it is free to use. The server it lives on costs money every month.",
      "If it has been useful to you, any support, however small, helps keep it running and gives it room to grow. Thank you for being here.",
    ],
  },
  users: {
    title: "You are on the waiting list",
    body: [
      "We are so sorry: Sonetopia runs on a small server, and every seat is taken at the moment. We have saved your place, so there is no need to sign up again. We will email you the moment a seat opens. We only use your email for that.",
      "If you would like to help us make more room sooner, your support would mean a lot.",
    ],
  },
  storage: {
    title: "Your space is full",
    body: [
      "Sorry about that. You have used all the storage that fits your account. Our server is small and its space is shared by everyone, so we cannot offer more right now.",
      "If you would like to help the project grow its capacity, your support would go a long way. Meanwhile, removing audio you no longer listen to frees up room.",
    ],
  },
}
