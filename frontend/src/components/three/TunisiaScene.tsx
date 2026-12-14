/**
 * Tunisia as an architect's model: each governorate is its own extruded solid with delegation
 * borders on top and one antenna mast per delegation, standing on a latitude/longitude survey grid.
 * Heights and positions are public geography; no operational data is drawn here.
 */
import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber'
import type { FeatureCollection, Geometry } from 'geojson'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { createRng } from '@/lib/rng'
import { projectedPolygons, ringSegments, type MapGovernorate } from './geo'
import { Callout, Camera, Graticule, noRaycast, Redraw, useSceneInk, type SceneInk } from './parts'

const LIFT = 0.34
const MAST = 0.085

function Region({
  region,
  geometry,
  delegations,
  hot,
  delay,
  animate,
  onHover,
  onSelect,
  ink,
}: {
  ink: SceneInk
  region: MapGovernorate
  geometry: Geometry
  delegations: FeatureCollection
  hot: boolean
  delay: number
  animate: boolean
  onHover: (id: string, over: boolean) => void
  onSelect: (id: string) => void
}) {
  const group = useRef<THREE.Group>(null)
  const poles = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)

  const { solid, edges, borders } = useMemo(() => {
    const shapes = projectedPolygons(geometry).map(([outline, ...holes]) => {
      const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
      shape.holes = holes.map((hole) => new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))))
      return shape
    })
    // Shapes are drawn east/north, then laid flat so that north points away and depth points up.
    const solid = new THREE.ExtrudeGeometry(shapes, { depth: region.height, bevelEnabled: false })
    solid.rotateX(-Math.PI / 2)
    const borders = new THREE.BufferGeometry().setFromPoints(ringSegments(delegations, (p) => p.gov === region.id).map(([x, north]) => new THREE.Vector3(x, region.height + 0.003, -north)))
    return { solid, edges: new THREE.EdgesGeometry(solid, 35), borders }
  }, [geometry, delegations, region.id, region.height])

  useEffect(
    () => () => {
      solid.dispose()
      edges.dispose()
      borders.dispose()
    },
    [solid, edges, borders],
  )

  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4()
    region.masts.forEach(([x, north], i) => {
      poles.current!.setMatrixAt(i, matrix.makeTranslation(x, region.height + MAST / 2, -north))
      heads.current!.setMatrixAt(i, matrix.makeTranslation(x, region.height + MAST, -north))
    })
    poles.current!.instanceMatrix.needsUpdate = true
    heads.current!.instanceMatrix.needsUpdate = true
  }, [region])

  useFrame((state) => {
    const node = group.current
    if (!node) return
    node.position.y += ((hot ? LIFT : 0) - node.position.y) * (animate ? 0.16 : 1)
    // The model assembles itself once, south to north.
    const t = animate ? Math.min(1, Math.max(0, (state.clock.elapsedTime - delay) / 0.9)) : 1
    node.scale.y = Math.max(0.001, 1 - (1 - t) ** 3)
  })

  return (
    <group ref={group}>
      <mesh
        geometry={solid}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          onHover(region.id, true)
        }}
        onPointerOut={() => onHover(region.id, false)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          // A drag that turns the model is not a click.
          if (e.delta < 6) onSelect(region.id)
        }}
      >
        <meshLambertMaterial attach="material-0" color={hot ? ink.hotCap : ink.cap} />
        <meshLambertMaterial attach="material-1" color={hot ? ink.hotSide : ink.side} />
      </mesh>
      <lineSegments geometry={borders} raycast={noRaycast}>
        <lineBasicMaterial color={hot ? ink.hotEdge : ink.border} transparent opacity={hot ? 0.55 : 0.2} />
      </lineSegments>
      <lineSegments geometry={edges} raycast={noRaycast}>
        <lineBasicMaterial color={hot ? ink.hotEdge : ink.edge} transparent opacity={hot ? 0.95 : 0.6} />
      </lineSegments>
      <instancedMesh ref={poles} args={[undefined, undefined, region.masts.length]} raycast={noRaycast}>
        <cylinderGeometry args={[0.0035, 0.0035, MAST, 4]} />
        <meshBasicMaterial color={hot ? ink.hotEdge : ink.pole} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, region.masts.length]} raycast={noRaycast}>
        <sphereGeometry args={[0.0125, 8, 8]} />
        <meshBasicMaterial color={hot ? ink.hotEdge : ink.head} />
      </instancedMesh>
    </group>
  )
}

/** Coverage rings that expand from one mast after another. */
function Pings({ regions, raised, ink }: { regions: MapGovernorate[]; raised: string | null; ink: SceneInk }) {
  const masts = useMemo(() => regions.flatMap((r) => r.masts.map(([x, north]) => ({ x, y: r.height + MAST, z: -north, id: r.id }))), [regions])
  const rng = useRef(createRng(42))
  const rings = useRef<(THREE.Mesh | null)[]>([])
  const state = useRef(Array.from({ length: 6 }, (_, i) => ({ t: i / 6, mast: (i * 41) % 264 })))

  useFrame((_, delta) => {
    state.current.forEach((ping, i) => {
      const ring = rings.current[i]
      if (!ring || !masts.length) return
      ping.t += delta * 0.42
      if (ping.t >= 1) {
        ping.t = 0
        ping.mast = rng.current.int(0, masts.length - 1)
      }
      const mast = masts[ping.mast % masts.length]
      ring.position.set(mast.x, mast.y + (mast.id === raised ? LIFT : 0), mast.z)
      ring.scale.setScalar(0.03 + ping.t * 0.34)
      ;(ring.material as THREE.MeshBasicMaterial).opacity = (1 - ping.t) ** 1.5
    })
  })

  return (
    <>
      {state.current.map((_, i) => (
        <mesh key={i} ref={(mesh) => void (rings.current[i] = mesh)} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <ringGeometry args={[0.86, 1, 40]} />
          <meshBasicMaterial color={ink.ring} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </>
  )
}

/** Turns the model: a slow sway, a little pointer parallax and whatever the visitor dragged. */
function Turntable({ turn, animate, children }: { turn: RefObject<number>; animate: boolean; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock, pointer }) => {
    if (!group.current) return
    const sway = animate ? Math.sin(clock.elapsedTime * 0.16) * 0.12 + pointer.x * 0.07 : 0
    group.current.rotation.y += (turn.current + sway - group.current.rotation.y) * (animate ? 0.07 : 1)
    // What was dragged slowly settles back to north-up.
    if (animate) turn.current *= 0.992
  })
  return <group ref={group}>{children}</group>
}

export default function TunisiaScene({
  regions,
  boundaries,
  selected,
  turn,
  animate,
  visible,
  onSelect,
  redraw,
  onLost,
}: {
  regions: MapGovernorate[]
  boundaries: { governorates: FeatureCollection; delegations: FeatureCollection }
  selected: string | null
  turn: RefObject<number>
  animate: boolean
  visible: boolean
  onSelect: (id: string) => void
  redraw: RefObject<(() => void) | null>
  /** The GPU dropped the WebGL context: the page shows the flat map instead. */
  onLost: () => void
}) {
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, window.innerWidth < 768 ? 1.4 : 1.8))
  const [hovered, setHovered] = useState<string | null>(null)
  const active = hovered ?? selected
  const ink = useSceneInk()
  const shapes = useMemo(() => new Map(boundaries.governorates.features.map((f) => [String(f.properties?.id), f.geometry])), [boundaries])
  const callout = regions.find((r) => r.id === active)

  useEffect(() => {
    if (!hovered) return
    document.body.style.cursor = 'pointer'
    return () => {
      document.body.style.cursor = ''
    }
  }, [hovered])

  return (
    <Canvas
      frameloop={!visible ? 'never' : animate ? 'always' : 'demand'}
      dpr={dpr}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', onLost, { once: true })}
      camera={{ position: [0, 7.6, 6.7], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
    >
      {/* A device that cannot keep up renders at a lower resolution. */}
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <Redraw handle={redraw} />
      <Camera />
      <ambientLight intensity={ink.ambient} />
      <directionalLight position={[-5, 8, 3]} intensity={ink.sun} />
      <directionalLight position={[6, 3, -4]} intensity={0.7} color="#ff9a44" />
      <Turntable turn={turn} animate={animate}>
        <Graticule ink={ink} />
        {regions.map((region) => (
          <Region
            key={region.id}
            region={region}
            geometry={shapes.get(region.id)!}
            delegations={boundaries.delegations}
            hot={active === region.id}
            delay={0.15 + (region.centre[1] + 4) * 0.11}
            animate={animate}
            onHover={(id, over) => setHovered((current) => (over ? id : current === id ? null : current))}
            onSelect={onSelect}
            ink={ink}
          />
        ))}
        {animate && <Pings regions={regions} raised={active} ink={ink} />}
        {callout && <Callout title={callout.title} secondary={callout.secondary} detail={callout.detail} centre={callout.centre} level={callout.height + LIFT + 0.02} ink={ink} />}
      </Turntable>
    </Canvas>
  )
}
