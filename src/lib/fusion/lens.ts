import { freeCanvas } from "@/lib/cinematic/letter-atlas"
import type { Matrix } from "@/lib/fusion/camera"

/**
 * A flat picture seen in perspective, with the blur of a moving camera. A canvas itself can only
 * shift, scale and slant, so this is left to the graphics card.
 */

const VERTEX = `
attribute vec2 corner;
varying vec2 at;
void main() {
  at = vec2(corner.x * 0.5 + 0.5, 0.5 - corner.y * 0.5);
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D page;
// from a point in the picture to the page: when the shutter opens, halfway, and when it closes
uniform mat3 opened;
uniform mat3 halfway;
uniform mat3 closed;
uniform vec2 haze;
uniform vec2 centre;
const int TAPS = 14;

vec2 through(mat3 look) {
  vec3 spot = look * vec3(at, 1.0);
  return spot.xy / spot.z;
}

float noise(vec2 spot) {
  return fract(52.9829189 * fract(dot(spot, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 a = through(opened);
  vec2 b = through(halfway);
  vec2 c = through(closed);
  vec2 speed = 4.0 * b - 3.0 * a - c;
  vec2 bend = 2.0 * (a + c) - 4.0 * b;
  vec2 off = (at - centre) * vec2(1.0, 1.1);
  float edge = length(off);
  // out of focus towards the edges
  vec2 soft = haze * smoothstep(0.34, 0.8, edge);
  float shift = noise(gl_FragCoord.xy);
  vec3 color;
  // most of the picture is in focus and hardly moves
  if (length(c - a) + length(bend) + length(soft) < 0.0004) {
    color = texture2D(page, c).rgb;
  } else {
    vec3 sum = vec3(0.0);
    for (int tap = 0; tap < TAPS; tap++) {
      float t = (float(tap) + shift) / float(TAPS);
      float turn = float(tap) * 2.39996 + shift * 6.28318;
      vec2 spot = a + t * (speed + t * bend) + soft * sqrt(t) * vec2(cos(turn), sin(turn));
      sum += texture2D(page, spot).rgb;
    }
    color = sum / float(TAPS);
  }
  color *= 1.0 - 0.34 * smoothstep(0.38, 0.95, edge);
  color += (shift - 0.5) * 0.012;
  gl_FragColor = vec4(color, 1.0);
}`

const columns = (m: Matrix) => new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]])

export class Lens {
  readonly canvas: HTMLCanvasElement
  private readonly gl: WebGLRenderingContext
  private readonly places: Record<"opened" | "halfway" | "closed" | "haze" | "centre", WebGLUniformLocation | null>

  /** Null on a device that cannot do this. */
  static create(): Lens | null {
    const canvas = document.createElement("canvas")
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      // without a graphics card a browser acts one out on the processor, at a few frames per second
      failIfMajorPerformanceCaveat: true,
    })
    if (!gl) return null
    try {
      return new Lens(canvas, gl)
    } catch {
      freeCanvas(canvas)
      return null
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.canvas = canvas
    this.gl = gl
    const program = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)
      if (!shader) throw new Error("This browser cannot draw in perspective")
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? "This browser cannot draw in perspective")
    }
    gl.useProgram(program)
    // one triangle that is larger than the picture
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(program, "corner")
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const place = (name: string) => gl.getUniformLocation(program, name)
    this.places = {
      opened: place("opened"),
      halfway: place("halfway"),
      closed: place("closed"),
      haze: place("haze"),
      centre: place("centre"),
    }
  }

  /** The graphics card can be taken away, for example from a tab in the background. */
  get isLost() {
    return this.gl.isContextLost()
  }

  /** `looks` take a point in the picture to the page: opened, halfway and closed. */
  draw(page: HTMLCanvasElement, width: number, height: number, looks: readonly Matrix[], centreY: number) {
    const { gl, canvas, places } = this
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    gl.viewport(0, 0, width, height)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, page)
    gl.uniformMatrix3fv(places.opened, false, columns(looks[0]))
    gl.uniformMatrix3fv(places.halfway, false, columns(looks[1]))
    gl.uniformMatrix3fv(places.closed, false, columns(looks[2]))
    const soft = 0.005 * Math.max(page.width, page.height)
    gl.uniform2f(places.haze, soft / page.width, soft / page.height)
    gl.uniform2f(places.centre, 0.5, centreY)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  release() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext()
    freeCanvas(this.canvas)
  }
}
