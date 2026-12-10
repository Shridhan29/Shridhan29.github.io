import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  Color,
  BufferGeometry,
  CylinderGeometry,
  EdgesGeometry,
  Float32BufferAttribute,
  type Group,
  type InstancedMesh,
  LineBasicMaterial,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
} from 'three'
import type { Layer } from '../layers'
import { useScrollStore } from '@/store/useScrollStore'
import { PALETTE } from '../palette'
import { Glow } from '../shared/Glow'
import { useStagedFrame } from '../useStagedFrame'
import { useGlowGain } from '../Effects'
import { Fog } from '../shared/Fog'
import { useQualityStore } from '@/store/useQualityStore'

/**
 * L5 · Cloud — Azure and GitHub Actions, how the work reaches production.
 *
 * A delivery pipeline read bottom to top: a rail climbing through four stage
 * markers — commit, build and test, container registry, deploy — to a cluster
 * of containers rising above it, the running service. Drawn into the empty
 * space under the dates in the Experience entry's left column on desktop.
 * Slow-crane camera language: seen from slightly above, turning gently.
 *
 * The stages light in order as the column rises through the screen (4.7):
 * commit, then build and test, then the registry, then deploy — a run of the
 * pipeline, played by scrolling.
 */

const DISTANCE = 6

/** Rail from the first stage to the last; the containers sit above it. */
const RAIL = { bottom: -1.45, top: 0.75 }
const STAGE_Y = [-1.45, -0.72, 0.02, 0.75]

/** Containers, as offsets from the top of the rail: rising, and fanned slightly. */
const CONTAINERS: [number, number, number][] = [
  [-0.32, 0.55, 0.1],
  [0.3, 0.62, -0.12],
  [0, 0.92, 0.22],
  [-0.22, 1.28, -0.18],
  [0.26, 1.36, 0.12],
  [0.02, 1.7, 0],
]
const CONTAINER = 0.34

const FOG_SHEETS = { low: 1, medium: 2, high: 4 } as const

/** A stage's indicator: dim while it waits, the layer's colour once it has run. */
const WAITING = new Color(PALETTE.slate)
const LIVE = new Color()
/** A waiting stage's outline: enough to read as a box on the dark page. */
const EDGE_WAITING = new Color(PALETTE.mist).multiplyScalar(0.55)

// Vertical extent of the whole pipeline, for centring and fitting it.
const TOP = RAIL.top + Math.max(...CONTAINERS.map(([, y]) => y)) + CONTAINER / 2
const BOTTOM = RAIL.bottom - 0.07
const SPAN_H = TOP - BOTTOM
const SPAN_W = 1.3

export function Cloud({ layer, index }: { layer: Layer; index: number }) {
  const group = useRef<Group>(null)
  const markers = useRef<InstancedMesh>(null)
  const lights = useRef<InstancedMesh>(null)
  const setEffect = useScrollStore((s) => s.setEffect)
  const litNow = useRef(-1)
  const gainNow = useRef(0)
  /** Fog sheets by tier: depth comes from sheets sliding past each other. */
  const sheets = useQualityStore((s) => FOG_SHEETS[s.tier])

  // Past 1.0 where bloom can pick it up, so a stage that has run glows.
  const gain = useGlowGain()
  LIVE.set(layer.color).multiplyScalar(gain)

  const parts = useMemo(() => {
    const markerGeometry = new BoxGeometry(0.4, 0.14, 0.4)
    const markerMaterial = new MeshPhysicalMaterial({
      color: PALETTE.ink,
      metalness: 0,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 2.5,
    })
    // Every marker's outline in one line set, coloured per vertex so a stage's
    // outline can light with it: without them the markers were black boxes on a
    // dark page until they ran.
    const markerBox = new BoxGeometry(0.4, 0.14, 0.4)
    const outline = new EdgesGeometry(markerBox)
    markerBox.dispose()
    const edgeSource = outline.attributes.position.array as Float32Array
    const edgePositions = new Float32Array(edgeSource.length * STAGE_Y.length)
    STAGE_Y.forEach((y, m) => {
      for (let i = 0; i < edgeSource.length; i += 3) {
        edgePositions[m * edgeSource.length + i] = edgeSource[i]
        edgePositions[m * edgeSource.length + i + 1] = edgeSource[i + 1] + y
        edgePositions[m * edgeSource.length + i + 2] = edgeSource[i + 2]
      }
    })
    outline.dispose()
    const edgeGeometry = new BufferGeometry()
    edgeGeometry.setAttribute('position', new Float32BufferAttribute(edgePositions, 3))
    edgeGeometry.setAttribute(
      'color',
      new Float32BufferAttribute(new Float32Array(edgePositions.length), 3),
    )
    const edgeMaterial = new LineBasicMaterial({ vertexColors: true, toneMapped: false })

    const lightGeometry = new BoxGeometry(0.3, 0.03, 0.02)
    const lightMaterial = new MeshBasicMaterial({ color: layer.color, toneMapped: false })

    // Every container's edges merged into one line set: one draw call for all.
    const box = new BoxGeometry(CONTAINER, CONTAINER, CONTAINER)
    const cube = new EdgesGeometry(box)
    box.dispose()
    const source = cube.attributes.position.array as Float32Array
    const merged = new Float32Array(source.length * CONTAINERS.length)
    CONTAINERS.forEach(([x, y, z], c) => {
      for (let i = 0; i < source.length; i += 3) {
        merged[c * source.length + i] = source[i] + x
        merged[c * source.length + i + 1] = source[i + 1] + y + RAIL.top
        merged[c * source.length + i + 2] = source[i + 2] + z
      }
    })
    cube.dispose()
    const containerGeometry = new BufferGeometry()
    containerGeometry.setAttribute('position', new Float32BufferAttribute(merged, 3))
    const containerMaterial = new LineBasicMaterial({ color: layer.color, toneMapped: false })

    const railGeometry = new CylinderGeometry(0.018, 0.018, RAIL.top - RAIL.bottom, 12)
    const railMaterial = new MeshPhysicalMaterial({
      color: PALETTE.slate,
      metalness: 0,
      roughness: 0.3,
      clearcoat: 1,
      envMapIntensity: 2,
    })

    return {
      markerGeometry,
      markerMaterial,
      edgeGeometry,
      edgeMaterial,
      lightGeometry,
      lightMaterial,
      containerGeometry,
      containerMaterial,
      railGeometry,
      railMaterial,
    }
  }, [layer.color])

  useLayoutEffect(() => {
    const dummy = new Object3D()
    // Every indicator starts dim; the frame loop lights them in order.
    lights.current?.setColorAt(0, WAITING)
    STAGE_Y.forEach((y, i) => {
      lights.current?.setColorAt(i, WAITING)
      dummy.position.set(0, y, 0)
      dummy.updateMatrix()
      markers.current?.setMatrixAt(i, dummy.matrix)
      // The indicator sits on the marker's front edge.
      dummy.position.set(0, y, 0.211)
      dummy.updateMatrix()
      lights.current?.setMatrixAt(i, dummy.matrix)
    })
    if (markers.current) markers.current.instanceMatrix.needsUpdate = true
    if (lights.current) lights.current.instanceMatrix.needsUpdate = true
  }, [])

  useLayoutEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts])

  useStagedFrame('cloud', index, group, DISTANCE, (fit, state) => {
    const g = group.current!

    // A stage lights once the column has carried it past the middle of the
    // screen: scrolling runs the pipeline from commit to deploy.
    const run = (fit.travel + 1) / 2
    const lit = Math.round(run * STAGE_Y.length)
    if (lit !== litNow.current || gain !== gainNow.current) {
      gainNow.current = gain
      litNow.current = lit
      setEffect('pipeline', lit)
      const mesh = lights.current
      if (mesh) {
        for (let i = 0; i < STAGE_Y.length; i++) {
          mesh.setColorAt(i, i < lit ? LIVE : WAITING)
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
      const colours = parts.edgeGeometry.getAttribute('color') as Float32BufferAttribute
      const perMarker = colours.count / STAGE_Y.length
      for (let i = 0; i < colours.count; i++) {
        const c = Math.floor(i / perMarker) < lit ? LIVE : EDGE_WAITING
        colours.setXYZ(i, c.r, c.g, c.b)
      }
      colours.needsUpdate = true
    }
    g.scale.setScalar(Math.min((fit.height * 0.86) / SPAN_H, (fit.width * 0.78) / SPAN_W))
    // Slow crane: looking down on it, turning gently.
    g.rotateX(0.3 + fit.travel * -0.06)
    g.rotateY(-0.5 + state.clock.elapsedTime * 0.08)
  })

  return (
    <group ref={group} visible={false} userData={{ layer: layer.id }}>
      {/* Centred on the whole pipeline, rail bottom to top container. */}
      <group position={[0, -(TOP + BOTTOM) / 2, 0]}>
        <mesh
          geometry={parts.railGeometry}
          material={parts.railMaterial}
          position={[0, (RAIL.top + RAIL.bottom) / 2, 0]}
        />
        <instancedMesh
          ref={markers}
          args={[parts.markerGeometry, parts.markerMaterial, STAGE_Y.length]}
        />
        <lineSegments geometry={parts.edgeGeometry} material={parts.edgeMaterial} />
        <instancedMesh
          ref={lights}
          args={[parts.lightGeometry, parts.lightMaterial, STAGE_Y.length]}
        />
        <lineSegments geometry={parts.containerGeometry} material={parts.containerMaterial} />
        {/* The containers rise through it (4.7): around the upper half of the column. */}
        <Fog
          color={layer.color}
          width={2.4}
          height={2.6}
          sheets={sheets}
          position={[0, RAIL.top + 0.7, 0]}
        />
        <Glow
          color={layer.color}
          width={2.6}
          height={4.6}
          strength={0.18}
          position={[0, 0.2, -0.7]}
        />
      </group>
    </group>
  )
}
