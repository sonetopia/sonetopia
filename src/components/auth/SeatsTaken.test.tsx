import { cleanup, render, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { SeatsTaken } from "@/components/auth/SeatsTaken"

const getSeats = vi.hoisted(() => vi.fn())
vi.mock("@/api/auth", () => ({ getSeats }))

afterEach(cleanup)

it.each([
  ["room", { users: 102, max: 200, free: 98, waiting: 0 }, "102 of 200 seats taken"],
  ["no room", { users: 200, max: 200, free: 0, waiting: 0 }, "200 of 200 seats taken, join the waiting list"],
  ["room for those waiting only", { users: 150, max: 200, free: 50, waiting: 50 }, "150 of 200 seats taken, join the waiting list"],
  ["room for more than those waiting", { users: 150, max: 200, free: 50, waiting: 49 }, "150 of 200 seats taken"],
])("with %s", async (_, seats, text) => {
  getSeats.mockResolvedValue(seats)
  const { container } = render(<SeatsTaken />)
  await waitFor(() => expect(container.textContent).toBe(text))
})

it("says nothing without a limit, or when the API does not know", async () => {
  getSeats.mockResolvedValueOnce({ users: 102, max: null, free: null, waiting: 0 })
  getSeats.mockRejectedValueOnce(new Error("Request failed (404)"))
  const { container } = render(
    <>
      <SeatsTaken />
      <SeatsTaken />
    </>
  )
  await waitFor(() => expect(getSeats).toHaveBeenCalled())
  await Promise.resolve()
  expect(container.textContent).toBe("")
})
