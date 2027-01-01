import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PlaylistForm } from "@/components/playlist/PlaylistForm"

afterEach(cleanup)

function openForm(props: { editing: boolean; hasCover?: boolean }) {
  const onSubmit = vi.fn()
  render(
    <PlaylistForm
      trigger={<button type="button">Open</button>}
      initial={props.editing ? { name: "Road trip" } : undefined}
      hasCover={props.hasCover}
      onSubmit={onSubmit}
    />
  )
  fireEvent.click(screen.getByText("Open"))
  return onSubmit
}

function choose(file: File) {
  const input = document.querySelector<HTMLInputElement>("#playlist-cover")!
  fireEvent.change(input, { target: { files: [file] } })
}

async function submitted(onSubmit: ReturnType<typeof vi.fn>) {
  fireEvent.click(screen.getByText("Save"))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  return onSubmit.mock.calls[0][0]
}

const image = new File(["cover"], "cover.png", { type: "image/png" })

describe("PlaylistForm cover", () => {
  it("can be chosen for a playlist that does not exist yet", async () => {
    const onSubmit = openForm({ editing: false })
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Road trip" } })
    choose(image)
    expect(await submitted(onSubmit)).toEqual({ name: "Road trip", cover: image })
  })

  it("starts empty again after closing", () => {
    openForm({ editing: false })
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Road trip" } })
    fireEvent.click(screen.getByText("Cancel"))
    fireEvent.click(screen.getByText("Open"))
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("")
  })

  it("leaves the cover alone when only the name is saved", async () => {
    const values = await submitted(openForm({ editing: true, hasCover: true }))
    expect(values.name).toBe("Road trip")
    expect(values.cover).toBeUndefined()
  })

  it("submits the chosen image", async () => {
    const onSubmit = openForm({ editing: true })
    choose(image)
    expect(screen.getByText("cover.png")).toBeTruthy()
    expect((await submitted(onSubmit)).cover).toBe(image)
  })

  it("submits null to remove the current cover, and can take that back", async () => {
    const onSubmit = openForm({ editing: true, hasCover: true })
    fireEvent.click(screen.getByLabelText("Remove the cover"))
    fireEvent.click(screen.getByLabelText("Keep the current cover"))
    fireEvent.click(screen.getByLabelText("Remove the cover"))
    expect((await submitted(onSubmit)).cover).toBeNull()
  })

  it("rejects a file that is not a supported image", async () => {
    const onSubmit = openForm({ editing: true })
    choose(new File(["x"], "cover.gif", { type: "image/gif" }))
    expect((await submitted(onSubmit)).cover).toBeUndefined()
  })
})
