import type { ComponentPropsWithoutRef, ReactNode } from "react"
import { Toaster, toast } from "@/components/ui/toast"
import { t } from "@/lib/i18n"
import { SIGN_IN_REQUIRED_MESSAGE } from "@/lib/session"

type ToastText = {
  title: string
  description?: string
  type?: "success" | "error" | "info"
  action?: ComponentPropsWithoutRef<"button">
}

const toToast = ({ action, ...text }: ToastText) => ({ ...text, actionProps: action })

export const notify = {
  success: (
    title: string,
    description?: string,
    action?: ComponentPropsWithoutRef<"button">
  ) =>
    toast.add({ title, description, type: "success", actionProps: action }),
  error: (title: string, description?: string) => {
    // A 401 already opened the sign-in dialog; a toast on top would be noise.
    if (title === t(SIGN_IN_REQUIRED_MESSAGE)) return
    return toast.add({ title, description, type: "error" })
  },
  /** Something worth knowing that nobody asked for: it stays a little longer, until it is acted on. */
  info: (title: string, description?: string, action?: ComponentPropsWithoutRef<"button">) => {
    const id = toast.add({
      title,
      description,
      type: "info",
      timeout: 10_000,
      actionProps: action && {
        ...action,
        onClick: (event) => {
          toast.close(id)
          action.onClick?.(event)
        },
      },
    })
    return id
  },
  /**
   * One toast that shows a spinner while `task` runs, then turns into its result: the
   * non-blocking alternative to a loading dialog. Same flow as Base UI's `toast.promise`, but a
   * sign-in failure closes the toast instead (the sign-in dialog already explains it).
   */
  promise: async <T,>(
    task: Promise<T>,
    options: {
      /** With `usualTime`, in milliseconds, a bar shows about how long it still takes. */
      loading: Omit<ToastText, "type"> & { usualTime?: number }
      success: (result: T) => ToastText
      error: (cause: unknown) => ToastText
    }
  ): Promise<T> => {
    const { usualTime, ...loading } = options.loading
    const id = toast.add({ ...toToast(loading), type: "loading", data: { usualTime } })
    try {
      const result = await task
      toast.update(id, { type: "success", ...toToast(options.success(result)) })
      return result
    } catch (cause) {
      const failure = options.error(cause)
      if (failure.title === t(SIGN_IN_REQUIRED_MESSAGE)) toast.close(id)
      else toast.update(id, { type: "error", ...toToast(failure) })
      throw cause
    }
  },
}

/** Mount once near the root; call `notify.success()` / `notify.error()`. */
export function NotificationToast({ children }: { children: ReactNode }) {
  return <Toaster>{children}</Toaster>
}
