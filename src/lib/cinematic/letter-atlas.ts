/** A letter or word that has been drawn before, and where to find it. */
export type Sprite = {
  page: HTMLCanvasElement
  x: number
  y: number
  width: number
  height: number
  /** From the sprite's left edge to where the text starts, and from its top to the text's middle. */
  originX: number
  originY: number
}

/** What to write: `font` is all of a CSS font but its size, with `$` in its place. */
export type Lettering = [text: string, font: string, color: string]

/** Gives a canvas's memory back now. Safari otherwise keeps it until it happens to clean up. */
export function freeCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0
  canvas.height = 0
}

const PAGE_WIDTH = 2048
const PAGE_HEIGHT = 1024
/** Enough for a few verses of Japanese at the size of a 1080p video. */
const MAX_PAGES = 12

/**
 * Letters as pictures. A browser draws a letter anew whenever its size or slant changes, which is
 * every frame under a moving camera and takes ten times too long. A picture of the letter can be
 * turned and scaled by the graphics card at hardly any cost.
 *
 * A page that has been drawn from is expensive to write on: the browser may have to copy all of its
 * 8 MB first. Letters added one by one, each just before its use, made that hundreds of megabytes
 * in a single frame. So `prepare` a whole batch before drawing with any of it.
 */
export class LetterAtlas {
  private readonly sprites = new Map<string, Sprite>()
  private pages: CanvasRenderingContext2D[] = []
  private x = 0
  private y = 0
  private size = 0
  /** Goes up whenever everything is thrown away. */
  private round = 0
  private readonly onLost: () => void

  /** `onLost` is called when the graphics card was taken away, and the letters with it. */
  constructor(onLost: () => void = () => {}) {
    this.onLost = onLost
  }

  /** Pixels per em of the pictures. Changing it starts over. */
  resize(size: number) {
    if (size === this.size) return
    this.size = size
    this.clear()
  }

  /** Draws those that are not there yet, so that none has to be added while they are in use. */
  prepare(letterings: Lettering[]) {
    const { round } = this
    for (const lettering of letterings) this.get(...lettering)
    // it was full and started over, which lost the first ones
    if (round !== this.round) for (const lettering of letterings) this.get(...lettering)
  }

  get(text: string, font: string, color: string): Sprite {
    const key = `${font}|${color}|${text}`
    const known = this.sprites.get(key)
    if (known) return known

    const em = this.size
    const height = Math.ceil(em * 1.5)
    let ctx = this.pages[this.pages.length - 1] ?? this.addPage()
    ctx.font = font.replace("$", `${em}px`)
    // slanted letters lean out of their box
    const margin = Math.ceil(em * 0.16)
    const width = Math.min(PAGE_WIDTH, Math.ceil(ctx.measureText(text).width) + margin * 2)
    if (this.x + width > PAGE_WIDTH) {
      this.x = 0
      this.y += height
    }
    if (this.y + height > PAGE_HEIGHT) {
      if (this.pages.length === MAX_PAGES) this.clear()
      ctx = this.addPage()
      ctx.font = font.replace("$", `${em}px`)
    }
    ctx.fillStyle = color
    ctx.fillText(text, this.x + margin, this.y + height / 2)
    const sprite: Sprite = {
      page: ctx.canvas,
      x: this.x,
      y: this.y,
      width,
      height,
      originX: margin,
      originY: height / 2,
    }
    this.x += width
    this.sprites.set(key, sprite)
    return sprite
  }

  clear() {
    this.round += 1
    this.sprites.clear()
    this.pages.forEach((page) => freeCanvas(page.canvas))
    this.pages = []
    this.x = 0
    this.y = 0
  }

  private addPage() {
    const canvas = document.createElement("canvas")
    canvas.width = PAGE_WIDTH
    canvas.height = PAGE_HEIGHT
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("This browser cannot draw")
    canvas.addEventListener("contextlost", this.onLost)
    ctx.textBaseline = "middle"
    this.pages.push(ctx)
    this.x = 0
    this.y = 0
    return ctx
  }
}
