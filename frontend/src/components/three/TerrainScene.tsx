/**
 * The dashboard's model: the same 24 governorates, but each solid is as tall as the figure being
 * measured and coloured by how concentrated it is. Frames are drawn only when something changes.
 */
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import type { FeatureCollection, Geometry } from 'geojson'
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { projectedPolygons } from './geo'
import { Callout, Camera, FONT, Graticule, noRaycast, Redraw, useLettering, useSceneInk, type SceneInk } from './parts'

export interface TerrainItem {
  id: string
  title: string
  secondary: string
  detail: string
  centre: [number, number]
  /** Extrusion height in scene units. */
  height: number
  color: string
  /** 1 to 3 for the worst governorates, which carry a numbered badge. */
  rank: number | null
}

function Badge({ rank, position, ink }: { rank: number; position: [number, number, number]; ink: SceneInk }) {
  const { texture } = useLettering(
    (ctx, canvas) => {
      canvas.width = canvas.height = 96
      ctx.beginPath()
      ctx.arc(48, 48, 44, 0, Math.PI * 2)
      ctx.fillStyle = ink.paper
      ctx.fill()
      ctx.lineWidth = 7
      ctx.strokeStyle = ink.ring
      ctx.stroke()
      ctx.fillStyle = ink.paperInk
      ctx.font = `800 52px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(rank), 48, 52)
    },
    `${rank}|${ink.paper}`,
  )
  return (
    <sprite position={position} scale={[0.3, 0.3, 1]} renderOrder={18} raycast={noRaycast}>
      <spriteMaterial map={texture} depthTest={false} transparent toneMapped={false} />
    </sprite>
  )
}

function Block({
  item,
  geometry,
  active,
  animate,
  ink,
  onHover,
  onSelect,
}: {
  item: TerrainItem
  geometry: Geometry
  active: boolean
  animate: boolean
  ink: SceneInk
  onHover: (id: string, over: boolean) => void
  onSelect: (id: string) => void
}) {
  const group = useRef<THREE.Group>(null)
  const invalidate = useThree((s) => s.invalidate)

  // One unit tall: the height is a scale, so changing the measure morphs the model.
  const { solid, edges } = useMemo(() => {
    const shapes = projectedPolygons(geometry).map(([outline, ...holes]) => {
      const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
      shape.holes = holes.map((hole) => new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))))
      return shape
    })
    const solid = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false })
    solid.rotateX(-Math.PI / 2)
    return { solid, edges: new THREE.EdgesGeometry(solid, 35) }
  }, [geometry])
  useEffect(
    () => () => {
      solid.dispose()
      edges.dispose()
    },
    [solid, edges],
  )

  useEffect(() => invalidate(), [item.height, item.color, active, invalidate])

  useFrame(() => {
    const node = group.current
    if (!node) return
    const gap = item.height - node.scale.y
    if (Math.abs(gap) < 0.002) {
      node.scale.y = item.height
      return
    }
    node.scale.y += gap * (animate ? 0.14 : 1)
    invalidate()
  })

  return (
    <group ref={group} scale={[1, 0.001, 1]}>
      <mesh
        geometry={solid}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          onHover(item.id, true)
        }}
        onPointerOut={() => onHover(item.id, false)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          // A drag that turns the model is not a click.
          if (e.delta < 6) onSelect(item.id)
        }}
      >
        <meshLambertMaterial color={item.color} emissive={item.color} emissiveIntensity={active ? 0.16 : 0} />
      </mesh>
      <lineSegments geometry={edges} raycast={noRaycast} renderOrder={active ? 2 : 1}>
        <lineBasicMaterial color={active ? ink.hotEdge : ink.edge} transparent opacity={active ? 1 : 0.55} />
      </lineSegments>
    </group>
  )
}

function Turn({ turn, children }: { turn: RefObject<number>; children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    if (group.current) group.current.rotation.y = turn.current
  })
  return <group ref={group}>{children}</group>
}

export default function TerrainScene({
  items,
  boundaries,
  selected,
  animate,
  turn,
  redraw,
  onSelect,
  onLost,
}: {
  items: TerrainItem[]
  boundaries: FeatureCollection
  selected: string
  animate: boolean
  turn: RefObject<number>
  redraw: RefObject<(() => void) | null>
  onSelect: (id: string) => void
  /** The GPU dropped the WebGL context: the page shows the flat map instead. */
  onLost: () => void
}) {
  const ink = useSceneInk()
  const [hovered, setHovered] = useState<string | null>(null)
  const shapes = useMemo(() => new Map(boundaries.features.map((f) => [String(f.properties?.id), f.geometry])), [boundaries])
  const active = hovered ?? selected
  const callout = items.find((i) => i.id === active)

  useEffect(() => {
    if (!hovered) return
    document.body.style.cursor = 'pointer'
    return () => {
      document.body.style.cursor = ''
    }
  }, [hovered])

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.8]}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', onLost, { once: true })}
      camera={{ position: [0, 7.6, 7], fov: 36 }}
      // No tone curve: a colour on the model has to read the same as in the legend.
      flat
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
    >
      <Redraw handle={redraw} />
      <Camera rise={0.68} run={0.74} />
      <ambientLight intensity={1.9} />
      <directionalLight position={[-5, 8, 3]} intensity={1.5} />
      <Turn turn={turn}>
        <Graticule ink={ink} />
        {items.map((item) => (
          <Block
            key={item.id}
            item={item}
            geometry={shapes.get(item.id)!}
            active={active === item.id}
            animate={animate}
            ink={ink}
            onHover={(id, over) => setHovered((current) => (over ? id : current === id ? null : current))}
            onSelect={onSelect}
          />
        ))}
        {items.map((item) => item.rank != null && item.id !== active && <Badge key={item.id} rank={item.rank} position={[item.centre[0], item.height + 0.2, -item.centre[1]]} ink={ink} />)}
        {callout && <Callout title={callout.title} secondary={callout.secondary} detail={callout.detail} centre={callout.centre} level={callout.height + 0.02} ink={ink} />}
      </Turn>
    </Canvas>
  )
}
