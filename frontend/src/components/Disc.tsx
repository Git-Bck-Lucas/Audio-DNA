import { useEffect, useRef, useState } from 'react'
import type { Trait } from '../api/client'
import { TRAIT_META, TRAIT_ORDER } from '../content/traits'
import fragmentShader from './disc.frag?raw'
import './Disc.css'

const VERTEX_SHADER = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'
const TURN_MS = 40_000
const HIGHLIGHT_MS = 2600
const START_ANGLE = 0.35

/**
 * Wie stark eine Spur aufleuchtet, folgt der Forschungslage: Ueber Offenheit verraet Musik am
 * meisten, ueber Extraversion etwas, ueber die anderen kaum etwas. Bewusst feine Unterschiede.
 */
const GLOW: Record<Trait, number> = {
  openness: 1,
  extraversion: 0.74,
  conscientiousness: 0.5,
  agreeableness: 0.5,
  neuroticism: 0.5,
}

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
}

/** Liefert eine Zeichenfunktion oder null, wenn der Browser kein WebGL kann. */
function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true })
  if (!gl) return null
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentShader)
  const program = gl.createProgram()
  if (!vertex || !fragment || !program) return null

  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)

  // Ein Dreieck, das groesser ist als die Flaeche, deckt sie komplett ab.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

  const uniform = {
    size: gl.getUniformLocation(program, 'size'),
    rot: gl.getUniformLocation(program, 'rot'),
    act: gl.getUniformLocation(program, 'act'),
  }

  return (size: number, angle: number, glow: number[]) => {
    if (canvas.width !== size) canvas.width = canvas.height = size
    gl.viewport(0, 0, size, size)
    gl.uniform1f(uniform.size, size)
    gl.uniform1f(uniform.rot, angle)
    gl.uniform1fv(uniform.act, glow)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

/**
 * Musik, Psychologie und DNA in einem Bild: eine CD mit fuenf Spuren, eine je Merkmal.
 * Reihum leuchtet eine Spur auf und ihr Name darunter, mit der Maus waehlt man selbst.
 */
export function Disc() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [turn, setTurn] = useState(0)
  const [hovered, setHovered] = useState<number | null>(null)
  const active = hovered ?? turn
  // Die Zeichenschleife laeuft ausserhalb von React und liest hier die aktuelle Spur.
  const activeRef = useRef(active)
  const redrawRef = useRef<() => void>(() => {})

  useEffect(() => {
    activeRef.current = active
    redrawRef.current()
  }, [active])

  useEffect(() => {
    if (prefersStill()) return
    const timer = setInterval(() => setTurn((index) => (index + 1) % TRAIT_ORDER.length), HIGHLIGHT_MS)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const draw = canvas && createRenderer(canvas)
    if (!canvas || !draw) return

    const still = prefersStill()
    const glow = TRAIT_ORDER.map(() => 0)
    let size = 0
    let frame = 0
    let visible = true

    function render(time: number) {
      if (!size || !draw) return
      glow.forEach((value, index) => {
        const goal = index === activeRef.current ? GLOW[TRAIT_ORDER[index]] : 0
        glow[index] = still ? goal : value + (goal - value) * 0.07
      })
      draw(size, START_ANGLE - (still ? 0 : (time / TURN_MS) * 2 * Math.PI), glow)
    }

    function loop(time: number) {
      render(time)
      frame = visible ? requestAnimationFrame(loop) : 0
    }

    // Genau so viele Bildpunkte wie auf dem Schirm, sonst skaliert der Browser und es wird unscharf.
    // Auf einfachen Bildschirmen doppelt so viele, sonst sind die Kanten gezackt.
    const resize = new ResizeObserver(([entry]) => {
      const exact = entry.devicePixelContentBoxSize?.[0].inlineSize
      const pixels = exact ?? entry.contentRect.width * window.devicePixelRatio
      size = Math.round(pixels) * (window.devicePixelRatio < 1.5 ? 2 : 1)
      if (still) render(0)
    })
    resize.observe(canvas)

    // Ausserhalb des Bildes nicht weiterrechnen, das spart Akku.
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible && !still && !frame) frame = requestAnimationFrame(loop)
    })
    watch.observe(canvas)

    redrawRef.current = () => {
      if (still) render(0)
    }

    return () => {
      visible = false
      cancelAnimationFrame(frame)
      resize.disconnect()
      watch.disconnect()
      redrawRef.current = () => {}
    }
  }, [])

  return (
    <div className="disc">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Eine schillernde CD mit fünf Spuren, in der Mitte eine gravierte Doppelhelix"
      />
      <ul className="disc__names" aria-label="Die Big Five">
        {TRAIT_ORDER.map((trait, index) => (
          <li
            key={trait}
            data-active={index === active}
            onPointerEnter={() => setHovered(index)}
            onPointerLeave={() => setHovered(null)}
          >
            {TRAIT_META[trait].name}
          </li>
        ))}
      </ul>
    </div>
  )
}
