import { createContext, useContext } from "react"

export type StageWindow = Window & typeof globalThis

/**
 * The window that the animated lyrics are in: the page itself, or the floating window. A browser
 * stops drawing a page nobody sees, so in the floating window everything that waits for the next
 * frame, or for a new size, has to ask that window and not the page behind it.
 */
export const StageWindowContext = createContext<StageWindow>(globalThis as StageWindow)
export const useStageWindow = () => useContext(StageWindowContext)
