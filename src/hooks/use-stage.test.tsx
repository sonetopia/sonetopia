import { act, render, screen } from "@testing-library/react"
import { useRef } from "react"
import { expect, it } from "vitest"
import { useRestored } from "@/hooks/use-stage"

function Stage() {
  const ref = useRef<HTMLCanvasElement>(null)
  const restored = useRestored(ref)
  return <canvas ref={ref} data-testid="stage" data-restored={restored} />
}

it("asks for a new drawing when the canvas has come back empty", async () => {
  render(<Stage />)
  const canvas = screen.getByTestId("stage")
  expect(canvas.dataset.restored).toBe("0")
  await act(async () => {
    canvas.dispatchEvent(new Event("contextrestored"))
    await new Promise((resolve) => requestAnimationFrame(resolve))
  })
  expect(canvas.dataset.restored).toBe("1")
})
