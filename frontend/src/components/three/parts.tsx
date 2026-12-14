/** Pieces shared by the 3D maps: colours that follow the theme, lettering, callouts and the camera. */
import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, type RefObject } from 'react'
import * as THREE from 'three'
import { cssVar } from '@/lib/palette'
import { usePrefs } from '@/stores/prefs'
import { project } from './geo'

const readInk = (dark: boolean) => ({
  cap: cssVar('--model-cap'),
  side: cssVar('--model-side'),
  edge: cssVar('--model-edge'),
  border: cssVar('--model-border'),
  hotCap: cssVar('--model-hot-cap'),
  hotSide: cssVar('--model-hot-side'),
  hotEdge: cssVar('--model-hot-edge'),
  pole: cssVar('--model-pole'),
  head: cssVar('--model-head'),
  ring: cssVar('--brand'),
  grid: cssVar('--model-grid'),
  gridInk: cssVar('--model-grid-ink'),
  paper: cssVar('--model-paper'),
  paperInk: cssVar('--model-paper-ink'),
  paperInk2: cssVar('--model-paper-ink-2'),
  // Pale solids need less light than night ones, or they wash out to white.
  ambient: dark ? 2.1 : 1.55,
  sun: dark ? 2.3 : 1.45,
})
export type SceneInk = ReturnType<typeof readInk>

/** The model's colours, read from the design tokens again whenever the theme changes. */
export const useSceneInk = () => {
  const theme = usePrefs((s) => s.resolvedTheme)
  return useMemo(() => readInk(theme === 'dark'), [theme])
}

export const noRaycast = () => null

export const FONT = "'Archivo Variable', 'IBM Plex Sans Arabic', sans-serif"
export const MONO = "'IBM Plex Mono', 'IBM Plex Sans Arabic', monospace"

/** A canvas texture for map lettering; canvas 2D shapes Arabic correctly. */
export const useLettering = (draw: (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void, deps: string) => {
  const result = useMemo(() => {
    const canvas = document.createElement('canvas')
    draw(canvas.getContext('2d')!, canvas)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return { texture, ratio: canvas.width / canvas.height }
    // The drawing only changes with what is named in `deps`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps])
  useEffect(() => () => result.texture.dispose(), [result])
  return result
}

/** A paper tag in the western margin with a leader line, the way an atlas labels a crowded coast. */
export function Callout({ title, secondary, detail, centre, level, ink }: { title: string; secondary: string; detail: string; centre: [number, number]; level: number; ink: SceneInk }) {
  const { texture, ratio } = useLettering(
    (ctx, canvas) => {
      const measure = (font: string, text: string) => {
        ctx.font = font
        return ctx.measureText(text).width
      }
      canvas.width = Math.ceil(Math.max(measure(`800 58px ${FONT}`, title), measure(`500 34px ${FONT}`, secondary), measure(`500 26px ${MONO}`, detail)) + 56)
      canvas.height = 172
      ctx.fillStyle = ink.paper
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = ink.ring
      ctx.fillRect(0, 0, canvas.width, 9)
      ctx.textAlign = 'center'
      ctx.fillStyle = ink.paperInk
      ctx.font = `800 58px ${FONT}`
      ctx.fillText(title, canvas.width / 2, 72)
      ctx.fillStyle = ink.paperInk2
      ctx.font = `500 34px ${FONT}`
      ctx.fillText(secondary, canvas.width / 2, 116)
      ctx.font = `500 26px ${MONO}`
      ctx.fillText(detail, canvas.width / 2, 154)
    },
    `${title}|${secondary}|${detail}|${ink.paper}`,
  )
  const viewport = useThree((s) => s.viewport)
  const [x, north] = centre
  const height = 0.66
  const width = height * ratio
  // Just west of the country, pulled inwards only when the canvas is too narrow for that.
  const tagX = Math.max(-2.05 - width / 2, -(viewport.width / 2 - width / 2 - 0.08))
  const leader = useMemo(
    () => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, level, -north), new THREE.Vector3(tagX + width / 2, level, -north)]),
    [x, level, north, tagX, width],
  )
  useEffect(() => () => leader.dispose(), [leader])
  return (
    <>
      <lineSegments geometry={leader} raycast={noRaycast} renderOrder={19}>
        <lineBasicMaterial color={ink.paper} depthTest={false} transparent />
      </lineSegments>
      <mesh position={[x, level, -north]} raycast={noRaycast} renderOrder={19}>
        <sphereGeometry args={[0.028, 10, 10]} />
        <meshBasicMaterial color={ink.paper} depthTest={false} transparent />
      </mesh>
      <sprite position={[tagX, level, -north]} scale={[width, height, 1]} renderOrder={20} raycast={noRaycast}>
        <spriteMaterial map={texture} depthTest={false} transparent toneMapped={false} />
      </sprite>
    </>
  )
}

/** Keeps the whole country framed, whatever the shape of the canvas. */
export function Camera({ rise = 0.75, run = 0.66 }: { rise?: number; run?: number }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  useLayoutEffect(() => {
    // Computed from the outlines: the whole country fits, aimed a little south of its middle.
    const distance = Math.max(10.6, 7.2 / (size.width / size.height))
    camera.position.set(0, distance * rise, distance * run + 0.45)
    camera.lookAt(0, 0, 0.45)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, invalidate, rise, run])
  return null
}

/** Hands the renderer's "draw one frame" function to the drag handler outside the canvas. */
export function Redraw({ handle }: { handle: RefObject<(() => void) | null> }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    handle.current = () => invalidate()
    return () => {
      handle.current = null
    }
  }, [handle, invalidate])
  return null
}

function GridLabel({ text, position, color }: { text: string; position: [number, number, number]; color: string }) {
  const { texture } = useLettering(
    (ctx, canvas) => {
      canvas.width = 128
      canvas.height = 44
      ctx.font = "500 30px 'IBM Plex Mono', 'IBM Plex Sans Arabic', monospace"
      ctx.textAlign = 'center'
      ctx.fillStyle = color
      ctx.fillText(text, 64, 32)
    },
    `${text}|${color}`,
  )
  return (
    <sprite position={position} scale={[0.52, 0.18, 1]} raycast={noRaycast}>
      <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

/** One line per degree of latitude and longitude, lettered like a survey sheet. */
export function Graticule({ ink }: { ink: SceneInk }) {
  const { geometry, labels } = useMemo(() => {
    const points: THREE.Vector3[] = []
    const labels: { text: string; position: [number, number, number] }[] = []
    const at = (lng: number, lat: number) => {
      const [x, north] = project(lng, lat)
      return new THREE.Vector3(x, -0.004, -north)
    }
    for (let lng = 7; lng <= 12; lng++) {
      points.push(at(lng, 29.8), at(lng, 37.9))
      labels.push({ text: `${lng}°E`, position: at(lng, 29.55).toArray() })
    }
    for (let lat = 30; lat <= 37; lat++) {
      points.push(at(6.7, lat), at(12.5, lat))
      if (lat % 2) labels.push({ text: `${lat}°N`, position: at(12.85, lat).toArray() })
    }
    return { geometry: new THREE.BufferGeometry().setFromPoints(points), labels }
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <>
      <lineSegments geometry={geometry} raycast={noRaycast}>
        <lineBasicMaterial color={ink.grid} transparent opacity={0.55} />
      </lineSegments>
      {labels.map((l) => (
        <GridLabel key={l.text} {...l} color={ink.gridInk} />
      ))}
    </>
  )
}
