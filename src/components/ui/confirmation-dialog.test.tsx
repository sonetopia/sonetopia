import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { ConfirmDialog } from "@/components/ui/confirmation-dialog"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

const BLUR = "backdrop-blur-sm"

afterEach(cleanup)

describe("ConfirmDialog", () => {
  it("dims what is behind it when it opens on its own", () => {
    render(
      <ConfirmDialog open onOpenChange={() => {}} title="Sure?" overlayClassName={BLUR} onConfirm={() => {}} />
    )
    expect(document.querySelector('[data-slot="alert-dialog-overlay"]')?.className).toContain(BLUR)
  })

  it("still dims the dialog it opens over", () => {
    // A nested dialog skips its backdrop unless told otherwise, which left the first dialog sharp.
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Export</DialogTitle>
          <ConfirmDialog
            open
            onOpenChange={() => {}}
            title="Stop exporting?"
            overlayClassName={BLUR}
            onConfirm={() => {}}
          />
        </DialogContent>
      </Dialog>
    )
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]')
    expect(overlay?.className).toContain(BLUR)
    // both sit at the same z-index, so the one later in the page is the one on top
    const dialog = document.querySelector('[data-slot="dialog-content"]')
    expect(dialog && overlay && dialog.compareDocumentPosition(overlay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
